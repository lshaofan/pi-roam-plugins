import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_ITEMS, MAX_PROMPT_LENGTH, MAX_TAG_LENGTH, normalizeItems } from "../normalize.ts";

describe("normalizeItems", () => {
	it("trims prompts and tags and collapses internal whitespace", () => {
		const result = normalizeItems([
			{ prompt: "  Run   the\tunit\n tests  ", tag: "  Verify  " },
			{ prompt: "检查   git   status", tag: "  复验 " },
		]);
		assert.deepEqual(result, [
			{ prompt: "Run the unit tests", tag: "Verify" },
			{ prompt: "检查 git status", tag: "复验" },
		]);
	});

	it("omits empty or whitespace-only tags while keeping valid prompts", () => {
		const result = normalizeItems([
			{ prompt: "Continue with step 2", tag: "   " },
			{ prompt: "Open the diff", tag: "" },
		]);
		assert.deepEqual(result, [{ prompt: "Continue with step 2" }, { prompt: "Open the diff" }]);
	});

	it("drops blank prompts and deduplicates case-insensitively", () => {
		const result = normalizeItems([
			{ prompt: "   " },
			{ prompt: "Run tests now", tag: "Test" },
			{ prompt: "  run   TESTS now ", tag: "Dup" },
			{ prompt: "Review the diff" },
		]);
		assert.deepEqual(result, [
			{ prompt: "Run tests now", tag: "Test" },
			{ prompt: "Review the diff" },
		]);
	});

	it("caps output to MAX_ITEMS and clamps prompt and tag lengths", () => {
		const longPrompt = "a".repeat(MAX_PROMPT_LENGTH + 40);
		const longTag = "t".repeat(MAX_TAG_LENGTH + 15);
		const result = normalizeItems([
			{ prompt: longPrompt, tag: longTag },
			{ prompt: "Second option" },
			{ prompt: "Third option should be dropped" },
		]);
		assert.equal(result.length, MAX_ITEMS);
		assert.equal(result[0]?.prompt.length, MAX_PROMPT_LENGTH);
		assert.equal(result[0]?.tag?.length, MAX_TAG_LENGTH);
		assert.equal(result[1]?.prompt, "Second option");
	});
});
