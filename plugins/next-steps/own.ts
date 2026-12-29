import { arr, obj, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { MAX_ITEMS, MAX_PROMPT_LENGTH, MAX_TAG_LENGTH, normalizeItems } from "./normalize.ts";

export { MAX_ITEMS, MAX_PROMPT_LENGTH, MAX_TAG_LENGTH, normalizeItems };

/** Direct tool name registered with the harness. */
export const SUGGEST_TOOL = "suggest_next_steps";

/** Tool input schema for `suggest_next_steps`. */
export const SuggestNextStepsArgs = obj({
	items: arr(
		obj({
			prompt: str({ min: 1, max: MAX_PROMPT_LENGTH }),
			tag: opt(str({ min: 1, max: MAX_TAG_LENGTH })),
		}),
		{ min: 1, max: MAX_ITEMS },
	),
});

export type SuggestNextStepsArgs = Static<typeof SuggestNextStepsArgs>;

/**
 * System prompt section injected while this plugin is enabled.
 * Kept fixed so provider prompt caches stay warm across turns.
 */
export const NEXT_STEPS_PROMPT =
	"## Next Steps (Interactive Chips Above Composer)\n" +
	"- **Exclusive Output**: Whenever suggesting next actions or presenting 1–2 concrete options for a person to choose from, " +
	"always and only call the direct tool `suggest_next_steps` to render clickable chips above the composer. " +
	"Never write a plain-text or bulleted list of follow-up prompts at the end of your reply.\n" +
	"- **When to Trigger**: Call it when replying to a person and the reply ends with clear follow-up actions " +
	"(wrapping up development, debugging, or research; offering 1–2 concrete plans; or waiting for confirmation to proceed or commit). " +
	"Skip it for simple factual Q&A, casual chat, replies with no follow-up action, subagent reports, or agent-to-agent messages.\n" +
	"- **Same-Response Tool Call (Critical)**: Output your complete final text reply AND emit the `suggest_next_steps` tool call " +
	"**together in the same assistant response** (text content + `suggest_next_steps` function call in one turn; calling it ends the turn immediately). " +
	"If you finish your text without emitting the `suggest_next_steps` tool call in that exact same response, NO chips will appear at all. " +
	"Never end your prose with a dangling colon (`:` / `：`) introducing chips; finish with a complete sentence ending in `.` / `?` / `。` / `？`.\n" +
	"- **Content Guidelines**: Provide 1–2 specific, actionable prompts in the same language as the conversation (most likely action first). " +
	"Keep each `prompt` to one concise sentence (~6–18 words in English, ~12–40 characters in Chinese), referencing real files, commands, or choices. " +
	"Optional `tag`: a short 1-word (2–4 chars in Chinese) label such as `Commit`, `Verify`, `Option A`, `Continue` (or `提交`, `复验`, `继续`). Never put a sentence in `tag`.\n" +
	"- **Authorization Boundary**: Present destructive or external actions (commit, push, merge, deploy, delete) only as explicit opt-in choices without implying pre-approval.";
