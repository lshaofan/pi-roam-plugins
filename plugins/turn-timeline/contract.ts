import type { EntryId } from "@earendil-works/pi-durable";
import {
	arr,
	bool,
	EpochMs,
	int,
	method,
	obj,
	opt,
	Session,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { turnTimelinePlugin } from "./plugin.ts";

/** One user-to-assistant turn summary displayed as a tick on the left rail. */
export const TimelineTurn = obj({
	entryId: int<EntryId>({ min: 1 }),
	index: int({ min: 1 }),
	userPreview: str({ max: 200 }),
	assistantPreview: opt(str({ max: 320 })),
	at: EpochMs,
});

export type TimelineTurn = Static<typeof TimelineTurn>;

/** List of timeline turns for a conversation. */
export const TimelineTurns = arr(TimelineTurn);
export type TimelineTurns = Static<typeof TimelineTurns>;

/** List of bookmarked entry IDs for a conversation. */
export const BookmarkedEntries = arr(int<EntryId>({ min: 1 }));
export type BookmarkedEntries = Static<typeof BookmarkedEntries>;

/**
 * Live per-conversation timeline feed hosted on the session worker.
 * Admitted from the session's agent thing via `admitBySessionAccess`.
 */
export const TimelineFeed = turnTimelinePlugin.remote("feed", {
	version: 1,
	params: { session: SessionId, conversation: ConversationKey },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: {
		turns: TimelineTurns,
		bookmarks: BookmarkedEntries,
	},
	methods: {
		toggleBookmark: method(obj({ entryId: int<EntryId>({ min: 1 }) }), bool()),
	},
	ticks: {
		read: { gives: ["turns", "bookmarks"] },
		send: { gives: ["read", "toggleBookmark"] },
	},
});
