import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT, t as uiText } from "@/lib/i18n";
import { LiveBadge } from "../live-badge";
import { formatTimeLabel, PX_PER_MS } from "./guide-utils";
import type { EpgProgram } from "@/lib/iptv/types";

const HIDE_DELAY_MS = 150;
const SHOW_DELAY_MS = 280;

/** What is left to see of a programme that ends `end` pixels into the hours, when the
 *  guide stands at `--from`: nothing is written in the last 48 pixels. A programme
 *  scrolled past keeps its full width, so that its title is there on the way back. */
const shownWidth = (end: number) => {
  const left = `(${end}px - var(--from, 0px))`;
  return `min(100%, max(min(${left}, (${left} - 48px) * 999), ${left} * -999))`;
};

export function GuideProgramBlock({
  program,
  windowStart,
  rowTop,
  rowHeight,
  nowMs,
  edge,
  onClick,
  replayable = false,
}: {
  program: EpgProgram;
  windowStart: number;
  rowTop: number;
  rowHeight: number;
  nowMs: number;
  /** width of the channel column: the title stops there while its programme scrolls under it */
  edge: number;
  onClick: () => void;
  replayable?: boolean;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [hovering, setHovering] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean } | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const showTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (hideTimerRef.current != null) clearTimeout(hideTimerRef.current);
    if (showTimerRef.current != null) clearTimeout(showTimerRef.current);
  }, []);

  const isPast = program.endMs <= nowMs;
  const isLive = !isPast && program.startMs <= nowMs && nowMs < program.endMs;

  const at = (program.startMs - windowStart) * PX_PER_MS;
  const width = (program.endMs - program.startMs) * PX_PER_MS;
  const compact = width < 70;
  const veryCompact = width < 40;

  const cancelHide = () => {
    if (hideTimerRef.current != null) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const scheduleHide = () => {
    cancelHide();
    hideTimerRef.current = window.setTimeout(() => {
      setHovering(false);
      hideTimerRef.current = null;
    }, HIDE_DELAY_MS);
  };

  const recomputePos = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const viewportW = window.innerWidth;
    const center = Math.max(170, Math.min(viewportW - 170, r.left + r.width / 2));
    const below = r.top < 180;
    setPos({
      left: center,
      top: below ? r.bottom + 8 : r.top - 8,
      below,
    });
  };

  const onEnter = () => {
    cancelHide();
    if (showTimerRef.current != null) return;
    showTimerRef.current = window.setTimeout(() => {
      showTimerRef.current = null;
      recomputePos();
      setHovering(true);
    }, SHOW_DELAY_MS);
  };

  const onLeave = () => {
    if (showTimerRef.current != null) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    scheduleHide();
  };

  const canReplay = isPast && !isLive && replayable;
  const stateClass = isLive
    ? "border-danger/50 bg-[color-mix(in_oklab,var(--color-danger)_16%,var(--color-elevated))] hover:border-danger"
    : canReplay
      ? "border-accent/35 bg-elevated hover:border-accent hover:bg-raised"
      : isPast
        ? "border-edge-soft bg-surface hover:bg-elevated"
        : "border-edge-soft bg-elevated hover:border-edge hover:bg-raised";
  const start = formatTimeLabel(program.startMs);
  const end = formatTimeLabel(program.endMs);
  const state = isLive ? t("Live") : canReplay ? t("Replay") : isPast ? t("Ended") : null;

  return (
    <>
      <div
        ref={ref}
        onMouseEnter={onEnter}
        onMouseLeave={onLeave}
        className={`absolute overflow-clip rounded-md border transition-colors duration-150 ${stateClass}`}
        style={{
          top: rowTop + 4,
          height: rowHeight - 9,
          insetInlineStart: at + 3,
          width: Math.max(20, width - 6),
        }}
      >
        {isLive && (
          // what has gone by, under the words, up to the line of the present
          <span
            aria-hidden
            className="absolute bottom-0 start-0 h-[3px] bg-danger"
            style={{ width: Math.max(0, (nowMs - program.startMs) * PX_PER_MS - 2) }}
          />
        )}
        <button
          data-program
          onClick={onClick}
          onFocus={onEnter}
          onBlur={onLeave}
          aria-label={[program.title, `${start} – ${end}`, state].filter(Boolean).join(", ")}
          className="absolute! inset-0 rounded-md focus-visible:-outline-offset-2!"
        />
        <div
          className={`pointer-events-none sticky flex h-full w-fit flex-col justify-center whitespace-nowrap ${compact ? "px-2" : "px-3"}`}
          style={{ insetInlineStart: edge, maxWidth: shownWidth(at + width - 6) }}
        >
          {/* As wide as its time, so a long title fades out here: the card that
              opens over it has all of it. */}
          <span data-no-translate className="flex min-w-0">
            <span
              dir="auto"
              className={`truncate font-semibold ${isPast ? "text-ink-subtle" : "text-ink"} ${veryCompact ? "text-caption" : "text-label"}`}
            >
              {program.title}
            </span>
          </span>
          {!compact && (
            // What does not fit wraps to a second line, which is out of sight. The
            // button's label says all of it.
            <div
              aria-hidden
              className={`flex h-[26px] flex-wrap gap-x-1.5 overflow-clip text-caption/[26px] ${isLive ? "text-ink-muted" : "text-ink-subtle"}`}
            >
              <span className="min-w-0 truncate">{start}</span>
              <span>{`– ${end}`}</span>
              {canReplay ? (
                <span className="flex items-center gap-1 font-semibold text-accent">
                  <RotateCcw size={12} strokeWidth={2.4} />
                  {t("Replay")}
                </span>
              ) : (
                isPast && <span>· {t("Ended")}</span>
              )}
            </div>
          )}
        </div>
      </div>
      {hovering && pos && (
        <ProgramTooltip
          program={program}
          pos={pos}
          isPast={isPast}
          isLive={isLive}
          onMouseEnter={cancelHide}
          onMouseLeave={scheduleHide}
        />
      )}
    </>
  );
}

function ProgramTooltip({
  program,
  pos,
  isPast,
  isLive,
  onMouseEnter,
  onMouseLeave,
}: {
  program: EpgProgram;
  pos: { left: number; top: number; below: boolean };
  isPast: boolean;
  isLive: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const t = useT();
  const startTime = formatTimeLabel(program.startMs);
  const endTime = formatTimeLabel(program.endMs);
  const durationMin = Math.round((program.endMs - program.startMs) / 60_000);
  return createPortal(
    <div
      role="tooltip"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="pointer-events-auto fixed z-[200] w-[320px] rounded-xl border border-edge-soft bg-elevated text-start text-ink shadow-[0_22px_60px_-12px_rgba(0,0,0,0.75)]"
      style={{
        left: pos.left,
        top: pos.top,
        transform: pos.below ? "translate(-50%, 0)" : "translate(-50%, -100%)",
      }}
    >
      <div className="flex flex-col gap-1.5 px-4 py-3">
        <div className="flex items-center gap-1.5">
          {isLive && <LiveBadge />}
          {isPast && !isLive && <span className="text-caption font-semibold text-ink-muted">{t("Ended")}</span>}
        </div>
        <h3 data-no-translate className="text-field font-semibold text-ink">
          {program.title}
        </h3>
        <div className="flex items-center gap-1.5 text-body text-ink-muted">
          <span>{`${startTime} – ${endTime}`}</span>
          <span className="text-ink-subtle">·</span>
          <span>{t("{n} min", { n: durationMin })}</span>
        </div>
      </div>
      {program.description && (
        <div className="border-t border-edge-soft px-4 py-2.5">
          <p
            dir="auto"
            className="text-body leading-relaxed text-ink-muted [display:-webkit-box] [-webkit-line-clamp:5] [-webkit-box-orient:vertical] overflow-hidden"
          >
            {program.description}
          </p>
        </div>
      )}
      {program.category && (
        <div className="border-t border-edge-soft px-4 py-2">
          <span className="text-caption font-medium text-ink-muted">
            {uiText(program.category)}
          </span>
        </div>
      )}
    </div>,
    document.body,
  );
}
