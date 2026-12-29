export type RawTimelineTurn = {
	readonly entryId: number;
	readonly index: number;
	readonly userPreview: string;
	readonly assistantPreview?: string;
	readonly at: number;
};

export type RawEntryLike = {
	readonly id: number;
	readonly kind: string;
	readonly userText?: string;
	readonly assistantText?: string;
	readonly timestamp?: number;
};

const USER_PREVIEW_MAX = 140;
const ASSISTANT_PREVIEW_MAX = 240;

/** Cleans markdown syntax and collapses whitespace into a concise preview string. */
export function cleanPreview(raw: string, maxLength: number): string {
	const cleaned = raw
		.replace(/```[\s\S]*?```/g, " [code] ")
		.replace(/`([^`]+)`/g, "$1")
		.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/^#{1,6}\s+/gm, "")
		.replace(/[*_~>]+/g, " ")
		.replace(/\s+/g, " ")
		.trim();
	if (cleaned.length <= maxLength) return cleaned;
	return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

/**
 * Pairs chronological user turns with the latest non-empty assistant text produced in each turn.
 * Ignores entries before the first user turn and skips blank system-only messages.
 */
export function buildTimelineTurns(entries: readonly RawEntryLike[]): RawTimelineTurn[] {
	const turns: {
		entryId: number;
		index: number;
		userPreview: string;
		assistantPreview?: string;
		at: number;
	}[] = [];

	for (const entry of entries) {
		if (entry.userText !== undefined) {
			const userPreview = cleanPreview(entry.userText, USER_PREVIEW_MAX);
			if (userPreview.length === 0) continue;
			turns.push({
				entryId: entry.id,
				index: turns.length + 1,
				userPreview,
				at: entry.timestamp ?? 0,
			});
			continue;
		}
		if (entry.assistantText !== undefined && turns.length > 0) {
			const preview = cleanPreview(entry.assistantText, ASSISTANT_PREVIEW_MAX);
			if (preview.length > 0) {
				turns[turns.length - 1]!.assistantPreview = preview;
			}
		}
	}

	return turns;
}
