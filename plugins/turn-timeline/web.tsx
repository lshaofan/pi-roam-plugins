import type { EntryId } from "@earendil-works/pi-durable";
import { BACKGROUND_CONTEXT, defineFacet, type SessionId, Translations } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { navigate, useComponent, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type ComposerButtonProps,
	composerPart,
	TranscriptEntryLink,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type CSSProperties, type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TimelineFeed, type TimelineTurn } from "./contract.ts";
import { messages } from "./messages.ts";
import { turnTimelinePlugin } from "./plugin.ts";
import styles from "./timeline.module.css";

const READ_TIMELINE = ["turns", "bookmarks"] as const;

function BookmarkIcon({ filled }: { readonly filled: boolean }) {
	return (
		<svg aria-hidden="true" fill={filled ? "currentColor" : "none"} viewBox="0 0 16 16">
			<path
				d="M4 2.75A1.25 1.25 0 0 1 5.25 1.5h5.5A1.25 1.25 0 0 1 12 2.75v11.5l-4-2.6-4 2.6V2.75Z"
				stroke="currentColor"
				strokeLinejoin="round"
				strokeWidth="1.35"
			/>
		</svg>
	);
}

function formatClock(at: number): string {
	if (!Number.isFinite(at) || at <= 0) return "";
	try {
		return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date(at));
	} catch {
		return "";
	}
}

/** Computes Dock-style magnification width/height/opacity for a tick based on distance from hovered index. */
function tickStyle(
	distance: number | null,
	isActive: boolean,
	isBookmarked: boolean,
): CSSProperties {
	let widthPx = isBookmarked ? 13 : isActive ? 14 : 8;
	let heightPx = isActive || isBookmarked ? 2 : 1.5;
	let opacity = isBookmarked ? 0.92 : isActive ? 0.85 : 0.42;

	if (distance !== null) {
		if (distance === 0) {
			widthPx = 22;
			heightPx = 2.5;
			opacity = 1;
		} else if (distance === 1) {
			widthPx = 16;
			heightPx = 2;
			opacity = 0.82;
		} else if (distance === 2) {
			widthPx = 12;
			heightPx = 1.75;
			opacity = 0.65;
		} else if (distance === 3) {
			widthPx = 10;
			heightPx = 1.5;
			opacity = 0.52;
		}
	}

	return {
		"--tick-width": `${widthPx}px`,
		"--tick-height": `${heightPx}px`,
		"--tick-opacity": opacity,
	} as CSSProperties;
}

function TimelineRail({
	session,
	conversation,
	container,
	turns,
	bookmarks,
	onToggleBookmark,
}: {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly container: HTMLElement;
	readonly turns: readonly TimelineTurn[];
	readonly bookmarks: readonly EntryId[];
	readonly onToggleBookmark: ((entryId: EntryId) => void) | undefined;
}) {
	const { t } = useMessages(messages);
	const EntryLink = useComponent(TranscriptEntryLink);

	const bookmarkSet = useMemo(() => new Set<number>(bookmarks), [bookmarks]);
	const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
	const [previewPos, setPreviewPos] = useState<{ left: number; top: number } | null>(null);
	const [activeEntryId, setActiveEntryId] = useState<number | null>(null);
	const [paneWideEnough, setPaneWideEnough] = useState<boolean>(true);
	const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	// Hide automatically if this conversation pane is narrower than 900px (e.g. split panes).
	useEffect(() => {
		const check = () => setPaneWideEnough(container.clientWidth >= 900);
		check();
		if (typeof ResizeObserver === "undefined") return;
		const ro = new ResizeObserver(check);
		ro.observe(container);
		return () => ro.disconnect();
	}, [container]);

	// Track whichever user turn is currently nearest the middle of the visible transcript viewport.
	useEffect(() => {
		let raf = 0;
		const updateActive = () => {
			raf = 0;
			const rect = container.getBoundingClientRect();
			const midY = rect.top + rect.height * 0.42;
			const nodes = container.querySelectorAll<HTMLElement>('[data-row-key^="e:"]');
			let bestId: number | null = null;
			let bestDist = Number.POSITIVE_INFINITY;
			for (const node of nodes) {
				const key = node.dataset.rowKey;
				if (!key) continue;
				const id = Number(key.slice(2));
				if (!Number.isFinite(id)) continue;
				const r = node.getBoundingClientRect();
				if (r.bottom < rect.top || r.top > rect.bottom) continue;
				const dist = Math.abs(r.top - midY);
				if (dist < bestDist) {
					bestDist = dist;
					bestId = id;
				}
			}
			if (bestId !== null) setActiveEntryId(bestId);
		};

		const onScroll = () => {
			if (raf === 0) raf = requestAnimationFrame(updateActive);
		};

		updateActive();
		container.addEventListener("scroll", onScroll, { capture: true, passive: true });
		return () => {
			container.removeEventListener("scroll", onScroll, { capture: true });
			if (raf !== 0) cancelAnimationFrame(raf);
		};
	}, [container, turns.length]);

	const cancelClose = useCallback(() => {
		if (closeTimer.current !== null) {
			clearTimeout(closeTimer.current);
			closeTimer.current = null;
		}
	}, []);

	const scheduleClose = useCallback(() => {
		cancelClose();
		closeTimer.current = setTimeout(() => {
			setHoveredIndex(null);
			setPreviewPos(null);
		}, 140);
	}, [cancelClose]);

	useEffect(() => cancelClose, [cancelClose]);

	const handleHover = useCallback(
		(index: number, el: HTMLElement) => {
			cancelClose();
			const rect = el.getBoundingClientRect();
			const clampedTop = Math.max(64, Math.min(window.innerHeight - 170, rect.top - 24));
			setHoveredIndex(index);
			setPreviewPos({ left: rect.right + 10, top: clampedTop });
		},
		[cancelClose],
	);

	const jumpToTurn = useCallback(
		(turn: TimelineTurn, href: string | undefined, event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
			event.preventDefault();
			const mountedRow = container.querySelector<HTMLElement>(`[data-row-key="e:${turn.entryId}"]`);
			if (mountedRow !== null) {
				mountedRow.scrollIntoView({ behavior: "smooth", block: "center" });
			}
			if (href !== undefined) {
				navigate(href);
			}
			setActiveEntryId(turn.entryId);
		},
		[container],
	);

	if (!paneWideEnough || turns.length < 2) return null;

	const hoveredTurn = hoveredIndex !== null ? turns[hoveredIndex] : undefined;
	const hoveredBookmarked = hoveredTurn !== undefined && bookmarkSet.has(hoveredTurn.entryId);

	return (
		<div className={styles.railHost} data-turn-timeline="">
			<nav
				aria-label={t("railLabel")}
				className={styles.rail}
				onMouseEnter={cancelClose}
				onMouseLeave={scheduleClose}
			>
				{turns.map((turn, index) => {
					const distance = hoveredIndex === null ? null : Math.abs(index - hoveredIndex);
					const isActive =
						activeEntryId !== null ? turn.entryId === activeEntryId : index === turns.length - 1;
					const isBookmarked = bookmarkSet.has(turn.entryId);
					const isHovered = hoveredIndex === index;
					const className = [
						styles.tickButton,
						isActive ? styles.tickActive : "",
						isBookmarked ? styles.tickBookmarked : "",
						isHovered ? styles.tickHovered : "",
					]
						.filter(Boolean)
						.join(" ");

					const style = tickStyle(distance, isActive, isBookmarked);

					if (EntryLink !== undefined) {
						return (
							<EntryLink conversation={conversation} entry={turn.entryId} key={turn.entryId} session={session}>
								{(href) => (
									<a
										aria-label={`${t("turnLabel", turn.index)}: ${turn.userPreview}`}
										className={className}
										href={href}
										onClick={(e) => jumpToTurn(turn, href, e)}
										onFocus={(e) => handleHover(index, e.currentTarget)}
										onMouseEnter={(e) => handleHover(index, e.currentTarget)}
										style={style}
									>
										<span className={styles.tickLine} />
									</a>
								)}
							</EntryLink>
						);
					}

					return (
						<button
							aria-label={`${t("turnLabel", turn.index)}: ${turn.userPreview}`}
							className={className}
							key={turn.entryId}
							onClick={(e) => jumpToTurn(turn, undefined, e)}
							onFocus={(e) => handleHover(index, e.currentTarget)}
							onMouseEnter={(e) => handleHover(index, e.currentTarget)}
							style={style}
							type="button"
						>
							<span className={styles.tickLine} />
						</button>
					);
				})}
			</nav>

			{hoveredTurn !== undefined && previewPos !== null ? (
				<div
					className={styles.preview}
					onMouseEnter={cancelClose}
					onMouseLeave={scheduleClose}
					style={{ left: `${previewPos.left}px`, top: `${previewPos.top}px` }}
				>
					<div className={styles.previewTop}>
						{EntryLink !== undefined ? (
							<EntryLink conversation={conversation} entry={hoveredTurn.entryId} session={session}>
								{(href) => (
									<a
										className={styles.previewJump}
										href={href}
										onClick={(e) => jumpToTurn(hoveredTurn, href, e)}
										title={t("jumpHint")}
									>
										<span className={styles.previewUser}>{hoveredTurn.userPreview}</span>
										<span className={styles.previewAssistant}>
											{hoveredTurn.assistantPreview ?? t("noReplyYet")}
										</span>
										<span className={styles.previewMeta}>
											<span>{t("turnLabel", hoveredTurn.index)}</span>
											{hoveredTurn.at > 0 ? <span>· {formatClock(hoveredTurn.at)}</span> : null}
										</span>
									</a>
								)}
							</EntryLink>
						) : (
							<button
								className={styles.previewJump}
								onClick={(e) => jumpToTurn(hoveredTurn, undefined, e)}
								title={t("jumpHint")}
								type="button"
							>
								<span className={styles.previewUser}>{hoveredTurn.userPreview}</span>
								<span className={styles.previewAssistant}>
									{hoveredTurn.assistantPreview ?? t("noReplyYet")}
								</span>
								<span className={styles.previewMeta}>
									<span>{t("turnLabel", hoveredTurn.index)}</span>
									{hoveredTurn.at > 0 ? <span>· {formatClock(hoveredTurn.at)}</span> : null}
								</span>
							</button>
						)}

						{onToggleBookmark !== undefined ? (
							<button
								aria-label={hoveredBookmarked ? t("bookmarkRemove") : t("bookmarkAdd")}
								aria-pressed={hoveredBookmarked}
								className={
									hoveredBookmarked
										? `${styles.bookmarkButton} ${styles.bookmarkButtonActive}`
										: styles.bookmarkButton
								}
								onClick={() => onToggleBookmark(hoveredTurn.entryId)}
								title={hoveredBookmarked ? t("bookmarkRemove") : t("bookmarkAdd")}
								type="button"
							>
								<BookmarkIcon filled={hoveredBookmarked} />
							</button>
						) : null}
					</div>
				</div>
			) : null}
		</div>
	);
}

function TurnTimelineAnchor({ where }: ComposerButtonProps) {
	const { session, conversation } = where;
	const params = session === undefined || conversation === undefined ? undefined : { session, conversation };
	const hold = useHeld(TimelineFeed, params, READ_TIMELINE);
	const anchorRef = useRef<HTMLSpanElement | null>(null);
	const [container, setContainer] = useState<HTMLElement | null>(null);

	useEffect(() => {
		const el = anchorRef.current;
		if (el === null) return;
		const zone = el.closest<HTMLElement>("[data-attach-drop]");
		setContainer(zone);
	}, [session, conversation]);

	const toggleFn = hold.kind === "ready" ? hold.held.can.send?.toggleBookmark : undefined;
	const onToggleBookmark = useMemo(
		() =>
			toggleFn === undefined
				? undefined
				: (entryId: EntryId) => {
						void toggleFn({ entryId }, BACKGROUND_CONTEXT).catch(() => {});
					},
		[toggleFn],
	);

	const turns = hold.kind === "ready" ? hold.held.data.turns : [];
	const bookmarks = hold.kind === "ready" ? hold.held.data.bookmarks : [];

	return (
		<>
			<span className={styles.anchor} data-turn-timeline-anchor="" ref={anchorRef} />
			{container !== null && session !== undefined && conversation !== undefined
				? createPortal(
						<TimelineRail
							bookmarks={bookmarks}
							container={container}
							conversation={conversation}
							onToggleBookmark={onToggleBookmark}
							session={session}
							turns={turns}
						/>,
						container,
					)
				: null}
		</>
	);
}

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	composerPart(self, {
		slot: "footer",
		part: turnTimelinePlugin.id("rail"),
		component: TurnTimelineAnchor,
	});
});
