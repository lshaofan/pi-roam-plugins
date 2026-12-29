import { nextStepsPlugin } from "./plugin.ts";

/** Localized UI strings for the Pi Roam Next Steps plugin. */
export const messages = nextStepsPlugin.messages({
	en: {
		regionLabel: "Suggested next steps",
		sendTitle: "Click to send this message",
		editInComposer: "Insert into composer to edit",
		insertedInComposer: "Inserted into composer",
		dismissAll: "Dismiss suggestions",
		cardSuggested: "Suggested next steps",
		cardSuggesting: "Suggesting next steps",
	},
	"zh-Hans": {
		regionLabel: "下一步建议",
		sendTitle: "点击直接发送",
		editInComposer: "填入输入框编辑",
		insertedInComposer: "已填入输入框",
		dismissAll: "关闭建议",
		cardSuggested: "已生成下一步建议",
		cardSuggesting: "正在生成下一步建议",
	},
});
