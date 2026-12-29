import { turnTimelinePlugin } from "./plugin.ts";

/** Localized UI strings for Turn Timeline. */
export const messages = turnTimelinePlugin.messages({
	en: {
		railLabel: "Conversation timeline",
		turnLabel: (index: number) => `Turn ${index}`,
		noReplyYet: "Waiting for reply…",
		bookmarkAdd: "Bookmark this turn",
		bookmarkRemove: "Remove bookmark",
		jumpHint: "Click to jump to this turn",
		attachmentOnly: "[Attachment]",
	},
	"zh-Hans": {
		railLabel: "对话时间轴",
		turnLabel: (index: number) => `第 ${index} 轮`,
		noReplyYet: "暂无回复摘要",
		bookmarkAdd: "收藏这一轮",
		bookmarkRemove: "取消收藏",
		jumpHint: "点击跳转到这一轮",
		attachmentOnly: "[附件消息]",
	},
});
