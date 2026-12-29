/** Maximum number of suggestion chips rendered per turn. */
export const MAX_ITEMS = 2;

/** Maximum length of a single prompt string. */
export const MAX_PROMPT_LENGTH = 300;

/** Maximum length of an optional short action tag. */
export const MAX_TAG_LENGTH = 24;

export type NormalizedNextStepItem = {
	readonly prompt: string;
	readonly tag?: string;
};

/** Trims, collapses whitespace, deduplicates (case-insensitive), and bounds raw suggestion items. */
export function normalizeItems(
	raw: readonly { readonly prompt: string; readonly tag?: string }[],
): NormalizedNextStepItem[] {
	const seen = new Set<string>();
	const items: NormalizedNextStepItem[] = [];
	for (const entry of raw) {
		const prompt = entry.prompt.replace(/\s+/g, " ").trim().slice(0, MAX_PROMPT_LENGTH);
		if (prompt.length === 0) continue;
		const key = prompt.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);

		const cleanTag = entry.tag?.replace(/\s+/g, " ").trim().slice(0, MAX_TAG_LENGTH);
		items.push(cleanTag && cleanTag.length > 0 ? { prompt, tag: cleanTag } : { prompt });
		if (items.length >= MAX_ITEMS) break;
	}
	return items;
}
