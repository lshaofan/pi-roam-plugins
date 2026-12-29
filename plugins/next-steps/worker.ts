import type { Observation, Observer } from "@earendil-works/pi-durable";
import {
	checkValue,
	type Context,
	contribute,
	defineFacet,
	epochNow,
	invalid,
	type Static,
	until,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, conversationId } from "@earendil-works/pi-roam/v1/harness";
import {
	admitBySessionAccess,
	type ConversationId,
	defineDoc,
	defineExtension,
	GenerationTask,
	hook,
	section,
} from "@earendil-works/pi-roam/v1/worker";
import { defineTool, HarnessPlugins, type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type NextStepsBatch, NextStepsBatchOrNull, NextStepsFeed } from "./contract.ts";
import { NEXT_STEPS_PROMPT, normalizeItems, SUGGEST_TOOL, SuggestNextStepsArgs } from "./own.ts";
import { nextStepsPlugin } from "./plugin.ts";

/** Durable per-conversation document storing the active next-steps suggestion batch. */
type NextStepsDocValue = {
	batch: NextStepsBatch | null;
};

const NextStepsDoc = defineDoc<NextStepsDocValue>({
	kind: nextStepsPlugin.id("batch"),
	version: 1,
	scope: "conversation",
	history: "latest",
	fork: "initial",
	initial: () => ({ batch: null }),
	checkpointWhen: () => true,
});

/** Local follower per conversation: observes `NextStepsDoc` once for every holder across harness reloads. */
const FollowedNextSteps = nextStepsPlugin.local("followed", {
	version: 1,
	params: { conversation: ConversationKey },
	members: { batch: NextStepsBatchOrNull },
});

async function observeNextSteps(
	open: OpenHarness,
	id: ConversationId,
	observer: Observer<Readonly<NextStepsDocValue>>,
	context: Context,
): Promise<Observation<Readonly<NextStepsDocValue>>> {
	const observed = await open.durable.observeDoc(NextStepsDoc, id, observer, context);
	if (observed !== undefined) return observed;
	await open.durable.commit(async (tx) => {
		await tx.doc(NextStepsDoc, id);
	}, context);
	return (await open.durable.observeDoc(NextStepsDoc, id, observer, context))!;
}

export default defineFacet((host) => {
	host.serve(FollowedNextSteps, ({ conversation }, own) => {
		const harness = own.registry(SessionHarness);
		own.retryOn(harness);
		const id = conversationId(conversation);
		const raw = own.follow(harness, async (open: OpenHarness, observer, ctx) => {
			if ((await open.durable.conversation(id, ctx)) === undefined) return { value: null, detach: () => {} };
			return observeNextSteps(open, id, observer, ctx);
		});
		const batch = own.derive([raw], ([value]) =>
			value === null ? null : ((value as NextStepsDocValue).batch ?? null),
		);
		return { batch };
	});

	host.serve(
		NextStepsFeed,
		({ conversation }, _principal, _admitted, own) => {
			const harness = own.registry(SessionHarness);
			const id = conversationId(conversation);
			const followed = own.get(FollowedNextSteps, { conversation });
			return {
				batch: () => followed.batch,
				dismiss: async ({ batchId }, ctx) => {
					const open = await until(harness, (found) => found !== undefined, ctx);
					if (open === undefined) return false;
					if ((await open.durable.conversation(id, ctx)) === undefined) {
						throw invalid("args", `next-steps: no conversation ${conversation} here`);
					}
					let dismissed = false;
					await open.durable.commit(async (tx) => {
						const doc = await tx.doc(NextStepsDoc, id);
						if (doc.batch !== null && doc.batch.batchId === batchId) {
							doc.batch = null;
							dismissed = true;
						}
					}, ctx);
					return dismissed;
				},
			};
		},
		{ admit: admitBySessionAccess(NextStepsFeed) },
	);

	contribute(host, nextStepsPlugin.id("harness"), (own) => {
		const sessionHarness = own.registry(SessionHarness);

		const suggestTool = defineTool({
			name: SUGGEST_TOOL,
			direct: true,
			callers: ["model"],
			description:
				"Render 1–2 clickable next-step suggestion chips above the composer at the end of a reply to a person. " +
				"Write your complete final reply text first, then call this tool alone as the last step of the turn; " +
				"calling it ends the turn immediately. Never call this from a Code Mode script.",
			parameters: SuggestNextStepsArgs,
			prepareArguments(args) {
				if (checkValue(SuggestNextStepsArgs, args) !== undefined) {
					throw new Error("Pass { items: [{ prompt, tag? }] } with 1 to 2 non-empty suggestions.");
				}
				const typed = args as Static<typeof SuggestNextStepsArgs>;
				const normalized = normalizeItems(typed.items);
				if (normalized.length === 0) {
					throw new Error("Provide at least 1 non-empty suggestion prompt.");
				}
				return { items: normalized };
			},
			replay: "safe",
			execute: async ({ items }, api, context) => {
				const open = sessionHarness.value;
				if (open === undefined) {
					return {
						isError: true,
						output: [{ type: "text", text: "Session harness is not ready to store next-step suggestions." }],
					};
				}
				const normalized = normalizeItems(items);
				if (normalized.length === 0) {
					return {
						isError: true,
						output: [{ type: "text", text: "No valid suggestion prompts provided." }],
					};
				}
				const batch: NextStepsBatch = {
					batchId: uuidv7(),
					items: normalized,
					createdAt: epochNow(),
				};
				await open.durable.commit(async (tx) => {
					const doc = await tx.doc(NextStepsDoc, api.conversationId);
					doc.batch = batch;
				}, context);
				return {
					output: [{ type: "text", text: `Displayed ${normalized.length} next-step suggestion(s) above the composer.` }],
					control: { terminate: true },
				};
			},
		});

		const extension = defineExtension({
			name: nextStepsPlugin.id("extension"),
			sections: [section("next_steps", () => NEXT_STEPS_PROMPT)],
			tools: [suggestTool],
			hooks: [
				hook(GenerationTask, {
					// Expire any stale suggestion chips as soon as a new turn begins in this conversation.
					beforeRequest: async (_request, api, context) => {
						const open = sessionHarness.value;
						if (open === undefined) return undefined;
						const current = await api.snapshot(NextStepsDoc, api.conversationId, context);
						if (current === undefined || current.batch === null) return undefined;
						await open.durable.commit(async (tx) => {
							const doc = await tx.doc(NextStepsDoc, api.conversationId);
							doc.batch = null;
						}, context);
						return undefined;
					},
				}),
			],
		});

		own.contribute(HarnessPlugins, [extension]);
	});
});
