import { BACKGROUND_CONTEXT, defineFacet, Translations, uuidv7 } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { CheckIcon, CloseIcon, EditIcon, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart, type ToolCard, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { useCallback, useEffect, useState } from "react";
import { type NextStepItem, NextStepsFeed } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./next-steps.module.css";
import { SUGGEST_TOOL } from "./own.ts";
import { nextStepsPlugin } from "./plugin.ts";

const READ_BATCH = ["batch"] as const;
const NO_READ = [] as const;

const SUGGEST_CARD: ToolCard = {
	describe: () => ({ kind: "agent", verb: messages.message("cardSuggested") }),
	running: () => ({ kind: "agent", verb: messages.message("cardSuggesting") }),
	input: () => null,
};

function ArrowIcon() {
	return (
		<svg aria-hidden="true" fill="none" viewBox="0 0 16 16">
			<path
				d="M4.5 11.5L11.5 4.5M11.5 4.5H6M11.5 4.5V10"
				stroke="currentColor"
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="1.5"
			/>
		</svg>
	);
}

function NextStepsBar({ where, insert, focus }: ComposerButtonProps) {
	const { t } = useMessages(messages);
	const { session, conversation } = where;
	const params = session === undefined || conversation === undefined ? undefined : { session, conversation };

	const feedHold = useHeld(NextStepsFeed, params, READ_BATCH);
	const convHold = useHeld(AgentConversation, params, NO_READ);

	const batch = feedHold.kind === "ready" ? feedHold.held.data.batch : null;
	const dismiss = feedHold.kind === "ready" ? feedHold.held.can.send?.dismiss : undefined;
	const submit = convHold.kind === "ready" ? convHold.held.can.send?.submit : undefined;

	const [hiddenBatchId, setHiddenBatchId] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const [insertedIndex, setInsertedIndex] = useState<number | null>(null);

	useEffect(() => {
		if (insertedIndex === null) return;
		const timer = setTimeout(() => setInsertedIndex(null), 1200);
		return () => clearTimeout(timer);
	}, [insertedIndex]);

	useEffect(() => {
		if (batch !== null && batch.batchId !== hiddenBatchId) {
			setBusy(false);
			setInsertedIndex(null);
		}
	}, [batch, hiddenBatchId]);

	const handleSend = useCallback(
		async (item: NextStepItem) => {
			if (batch === null || submit === undefined || busy) return;
			const currentBatchId = batch.batchId;
			setBusy(true);
			setHiddenBatchId(currentBatchId);
			try {
				if (dismiss !== undefined) {
					void dismiss({ batchId: currentBatchId }, BACKGROUND_CONTEXT).catch(() => {});
				}
				await submit({ parts: [item.prompt], whenBusy: "steer", requestId: uuidv7() }, BACKGROUND_CONTEXT);
			} catch {
				setHiddenBatchId(null);
			} finally {
				setBusy(false);
			}
		},
		[batch, busy, dismiss, submit],
	);

	const handleEdit = useCallback(
		(item: NextStepItem, index: number) => {
			insert(item.prompt);
			focus();
			setInsertedIndex(index);
		},
		[focus, insert],
	);

	const handleDismiss = useCallback(() => {
		if (batch === null) return;
		const currentBatchId = batch.batchId;
		setHiddenBatchId(currentBatchId);
		if (dismiss !== undefined) {
			void dismiss({ batchId: currentBatchId }, BACKGROUND_CONTEXT).catch(() => {});
		}
	}, [batch, dismiss]);

	if (batch === null || submit === undefined || hiddenBatchId === batch.batchId || batch.items.length === 0) {
		return null;
	}

	return (
		<div aria-label={t("regionLabel")} className={styles.wrapper} data-next-steps-bar="" role="region">
			<div className={styles.header}>
				<span className={styles.heading}>{t("regionLabel")}</span>
				<button
					aria-label={t("dismissAll")}
					className={styles.dismissButton}
					onClick={handleDismiss}
					title={t("dismissAll")}
					type="button"
				>
					<CloseIcon />
				</button>
			</div>
			<div className={styles.list}>
				{batch.items.map((item, index) => {
					const wasInserted = insertedIndex === index;
					return (
						<div className={styles.chip} data-next-step-chip={String(index)} key={`${batch.batchId}-${index}`}>
							<button
								className={styles.sendButton}
								disabled={busy}
								onClick={() => void handleSend(item)}
								title={t("sendTitle")}
								type="button"
							>
								<span className={styles.arrow}>
									<ArrowIcon />
								</span>
								{item.tag ? <span className={styles.tag}>{item.tag}</span> : null}
								<span className={styles.prompt}>{item.prompt}</span>
							</button>
							<button
								aria-label={wasInserted ? t("insertedInComposer") : t("editInComposer")}
								className={wasInserted ? `${styles.editButton} ${styles.editButtonInserted}` : styles.editButton}
								disabled={busy}
								onClick={() => handleEdit(item, index)}
								title={wasInserted ? t("insertedInComposer") : t("editInComposer")}
								type="button"
							>
								{wasInserted ? <CheckIcon /> : <EditIcon />}
							</button>
						</div>
					);
				})}
			</div>
		</div>
	);
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	toolCard(self, SUGGEST_TOOL, SUGGEST_CARD);
	composerPart(self, {
		slot: "below",
		part: nextStepsPlugin.id("chips"),
		component: NextStepsBar,
	});
});
