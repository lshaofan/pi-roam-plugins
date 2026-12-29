import {
	arr,
	bool,
	EpochMs,
	method,
	nul,
	obj,
	opt,
	Session,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { nextStepsPlugin } from "./plugin.ts";

/** One actionable follow-up suggestion chip. */
export const NextStepItem = obj({
	prompt: str({ min: 1, max: 300 }),
	tag: opt(str({ min: 1, max: 24 })),
});

export type NextStepItem = Static<typeof NextStepItem>;

/** The active suggestion batch for a single conversation. */
export const NextStepsBatch = obj({
	batchId: str({ min: 1, max: 128 }),
	items: arr(NextStepItem, { min: 1, max: 2 }),
	createdAt: EpochMs,
});

export type NextStepsBatch = Static<typeof NextStepsBatch>;

/** Nullable active batch state observed by the composer below slot. */
export const NextStepsBatchOrNull = union([NextStepsBatch, nul()]);

export type NextStepsBatchOrNull = Static<typeof NextStepsBatchOrNull>;

/**
 * Live per-conversation next-step suggestions served from the session worker.
 * Admitted from the session's agent thing via `admitBySessionAccess` (`read` & `send` ticks).
 */
export const NextStepsFeed = nextStepsPlugin.remote("feed", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { batch: NextStepsBatchOrNull },
	methods: {
		dismiss: method(obj({ batchId: str({ min: 1, max: 128 }) }), bool()),
	},
	ticks: {
		read: { gives: ["batch"] },
		send: { gives: ["read", "dismiss"] },
	},
});
