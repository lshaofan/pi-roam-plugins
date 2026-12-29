import type { EntryId, EntryRecord, Observation, Observer } from "@earendil-works/pi-durable";
import {
	type Context,
	defineFacet,
	type EpochMs,
	invalid,
	until,
} from "@earendil-works/pi-roam/v1";
import {
	ConversationKey,
	conversationId,
	inputAuthor,
	saidParts,
} from "@earendil-works/pi-roam/v1/harness";
import {
	admitBySessionAccess,
	type Conversation,
	type ConversationId,
	type ConversationView,
	defineDoc,
} from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { BookmarkedEntries, TimelineFeed, type TimelineTurn, TimelineTurns } from "./contract.ts";
import { buildTimelineTurns, type RawEntryLike } from "./extract.ts";
import { turnTimelinePlugin } from "./plugin.ts";

/** Durable per-conversation document storing bookmarked turn entry IDs. */
type BookmarksDocValue = {
	ids: EntryId[];
};

const BookmarksDoc = defineDoc<BookmarksDocValue>({
	kind: turnTimelinePlugin.id("bookmarks"),
	version: 1,
	scope: "conversation",
	history: "latest",
	fork: "initial",
	initial: () => ({ ids: [] }),
	checkpointWhen: () => true,
});

/** Local follower per conversation: scans committed entries once and incrementally appends new turns. */
const FollowedTimeline = turnTimelinePlugin.local("followed", {
	version: 1,
	params: { conversation: ConversationKey },
	members: {
		turns: TimelineTurns,
		bookmarks: BookmarkedEntries,
	},
});

async function observeBookmarks(
	open: OpenHarness,
	id: ConversationId,
	observer: Observer<Readonly<BookmarksDocValue>>,
	context: Context,
): Promise<Observation<Readonly<BookmarksDocValue>>> {
	const observed = await open.durable.observeDoc(BookmarksDoc, id, observer, context);
	if (observed !== undefined) return observed;
	await open.durable.commit(async (tx) => {
		await tx.doc(BookmarksDoc, id);
	}, context);
	return (await open.durable.observeDoc(BookmarksDoc, id, observer, context))!;
}

/** Converts a Durable `EntryRecord` into a minimal `RawEntryLike` for turn extraction. */
function toRawEntry(entry: EntryRecord): RawEntryLike | undefined {
	const modelMsg = entry.model?.[0] as
		| {
				readonly role?: string;
				readonly content?: readonly { readonly type?: string; readonly text?: string }[];
				readonly timestamp?: number;
		  }
		| undefined;
	if (modelMsg === undefined) return undefined;

	const author = inputAuthor(entry);
	if (author?.kind === "person" && modelMsg.role === "user" && Array.isArray(modelMsg.content)) {
		const parts = saidParts(modelMsg.content as readonly { readonly type: string; readonly text?: string }[], entry);
		const text = parts
			.flatMap((part) => (part.type === "text" && typeof part.text === "string" ? [part.text] : []))
			.join("\n")
			.trim();
		const hasAttachment = parts.some((part) => part.type !== "text");
		return {
			id: entry.id,
			kind: entry.kind,
			userText: text.length > 0 ? text : hasAttachment ? "[Attachment]" : "",
			timestamp: typeof modelMsg.timestamp === "number" ? modelMsg.timestamp : 0,
		};
	}

	if (modelMsg.role === "assistant" && Array.isArray(modelMsg.content)) {
		const text = modelMsg.content
			.flatMap((part) => (part.type === "text" && typeof part.text === "string" ? [part.text] : []))
			.join("\n")
			.trim();
		if (text.length === 0) return undefined;
		return {
			id: entry.id,
			kind: entry.kind,
			assistantText: text,
			timestamp: typeof modelMsg.timestamp === "number" ? modelMsg.timestamp : 0,
		};
	}

	return undefined;
}

async function scanAllEntries(conversation: Conversation, ctx: Context): Promise<{
	raw: RawEntryLike[];
	lastEntryId: number;
}> {
	const raw: RawEntryLike[] = [];
	let lastEntryId = 0;
	let cursor: Parameters<Conversation["entries"]>[2] = undefined;
	for (let pageCount = 0; pageCount < 200; pageCount++) {
		const page = await conversation.entries({ order: "ascending" }, 100, cursor, ctx);
		for (const entry of page.items) {
			if (entry.id > lastEntryId) lastEntryId = entry.id;
			const mapped = toRawEntry(entry);
			if (mapped !== undefined) raw.push(mapped);
		}
		if (page.next === undefined || page.items.length === 0) break;
		cursor = page.next;
	}
	return { raw, lastEntryId };
}

function toContractTurns(raw: readonly RawEntryLike[]): TimelineTurn[] {
	return buildTimelineTurns(raw).map((turn) => ({
		entryId: turn.entryId as EntryId,
		index: turn.index,
		userPreview: turn.userPreview,
		...(turn.assistantPreview !== undefined ? { assistantPreview: turn.assistantPreview } : {}),
		at: turn.at as EpochMs,
	}));
}

export default defineFacet((host) => {
	host.serve(FollowedTimeline, ({ conversation }, own) => {
		const harness = own.registry(SessionHarness);
		own.retryOn(harness);
		const id = conversationId(conversation);

		const initialScan = own.follow(harness, async (open: OpenHarness, _observer, ctx) => {
			const conv = await open.durable.conversation(id, ctx);
			if (conv === undefined) return { value: { raw: [] as RawEntryLike[], lastEntryId: 0 }, detach: () => {} };
			return { value: await scanAllEntries(conv, ctx), detach: () => {} };
		});

		const liveView = own.follow(harness, async (open: OpenHarness, observer, ctx) => {
			if ((await open.durable.conversation(id, ctx)) === undefined) return { value: null, detach: () => {} };
			return open.durable.observeConversation(id, observer, ctx);
		});

		let cacheKey = "";
		let cachedTurns: TimelineTurn[] = [];
		const seenById = new Map<number, RawEntryLike>();

		const turns = own.derive([initialScan, liveView], ([init, view]) => {
			for (const item of init.raw) {
				if (!seenById.has(item.id)) seenById.set(item.id, item);
			}
			if (view !== null) {
				for (const entry of (view as ConversationView).entries) {
					if (seenById.has(entry.id)) continue;
					const mapped = toRawEntry(entry);
					if (mapped !== undefined) seenById.set(entry.id, mapped);
				}
			}
			const ordered = [...seenById.values()].sort((a, b) => a.id - b.id);
			const nextTurns = toContractTurns(ordered);
			const nextKey = nextTurns
				.map((t) => `${t.entryId}:${t.assistantPreview?.length ?? 0}`)
				.join("|");
			if (nextKey === cacheKey) return cachedTurns;
			cacheKey = nextKey;
			cachedTurns = nextTurns;
			return cachedTurns;
		});

		const bookmarksDoc = own.follow(harness, async (open: OpenHarness, observer, ctx) => {
			if ((await open.durable.conversation(id, ctx)) === undefined) return { value: null, detach: () => {} };
			return observeBookmarks(open, id, observer, ctx);
		});

		const bookmarks = own.derive([bookmarksDoc], ([value]) =>
			value === null ? [] : [...(value as BookmarksDocValue).ids],
		);

		return { turns, bookmarks };
	});

	host.serve(
		TimelineFeed,
		({ conversation }, _principal, _admitted, own) => {
			const harness = own.registry(SessionHarness);
			const id = conversationId(conversation);
			const followed = own.get(FollowedTimeline, { conversation });

			return {
				turns: () => followed.turns,
				bookmarks: () => followed.bookmarks,
				toggleBookmark: async ({ entryId }, ctx) => {
					const open = await until(harness, (found) => found !== undefined, ctx);
					if (open === undefined) return false;
					if ((await open.durable.conversation(id, ctx)) === undefined) {
						throw invalid("args", `turn-timeline: no conversation ${conversation} here`);
					}
					let added = false;
					await open.durable.commit(async (tx) => {
						const doc = await tx.doc(BookmarksDoc, id);
						const existing = doc.ids.indexOf(entryId);
						if (existing >= 0) {
							doc.ids.splice(existing, 1);
							added = false;
						} else {
							doc.ids.push(entryId);
							added = true;
						}
					}, ctx);
					return added;
				},
			};
		},
		{ admit: admitBySessionAccess(TimelineFeed) },
	);
});
