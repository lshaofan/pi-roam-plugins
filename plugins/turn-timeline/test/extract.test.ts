import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildTimelineTurns, cleanPreview } from "../extract.ts";

describe("cleanPreview", () => {
	it("strips markdown formatting and collapses whitespace", () => {
		const raw = "## Title\n\nCheck `src/app.ts` and [the docs](https://example.com)\n```ts\nconst x = 1;\n```";
		assert.equal(cleanPreview(raw, 120), "Title Check src/app.ts and the docs [code]");
	});

	it("truncates long strings cleanly with ellipsis", () => {
		const out = cleanPreview("abcdefghij", 6);
		assert.equal(out, "abcde…");
	});
});

describe("buildTimelineTurns", () => {
	it("pairs user turns with their latest non-empty assistant text", () => {
		const turns = buildTimelineTurns([
			{ id: 1, kind: "assistant", assistantText: "Orphan before user", timestamp: 100 },
			{ id: 2, kind: "input", userText: "First question", timestamp: 200 },
			{ id: 3, kind: "assistant", assistantText: "Initial tool narration", timestamp: 210 },
			{ id: 4, kind: "assistant", assistantText: "Final answer for turn 1", timestamp: 220 },
			{ id: 5, kind: "input", userText: "   ", timestamp: 250 },
			{ id: 6, kind: "input", userText: "Second **question**", timestamp: 300 },
			{ id: 7, kind: "assistant", assistantText: "Answer for turn 2", timestamp: 320 },
		]);

		assert.deepEqual(turns, [
			{
				entryId: 2,
				index: 1,
				userPreview: "First question",
				assistantPreview: "Final answer for turn 1",
				at: 200,
			},
			{
				entryId: 6,
				index: 2,
				userPreview: "Second question",
				assistantPreview: "Answer for turn 2",
				at: 300,
			},
		]);
	});
});
