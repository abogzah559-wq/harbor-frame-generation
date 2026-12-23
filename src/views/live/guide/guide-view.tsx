import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link2, Loader2 } from "lucide-react";
import { useT, formatNumber } from "@/lib/i18n";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import { useEpgMapVersion } from "@/lib/iptv/epg-map";
import { channelHasCatchup } from "@/lib/iptv/catchup";
import type { EpgIndex, EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { isRtl, setScrolled } from "@/lib/scroll-dir";
import { useLazyVisible } from "../hooks/use-lazy-visible";
import { EpgMatchModal } from "./epg-match-modal";
import { GuideChannelCell } from "./guide-channel-cell";
import { GuideProgramBlock } from "./guide-program-block";
import { GuideTimeRuler } from "./guide-time-ruler";
import {
  CHANNEL_COL_PX,
  PX_PER_MS,
  SLOT_PX,
  ROW_HEIGHT_PX,
  RULER_HEIGHT_PX,
  WINDOW_HOURS,
  WINDOW_PX,
  clampDuration,
  startOfWindow,
} from "./guide-utils";

const COL_MIN = 140;
const COL_MAX = 560;
const COL_KEY = "harbor.guide.channel-col-px";

function loadColPx(): number {
  try {
    const v = parseInt(localStorage.getItem(COL_KEY) ?? "", 10);
    if (Number.isFinite(v) && v >= COL_MIN && v <= COL_MAX) return v;
  } catch {}
  return CHANNEL_COL_PX;
}

export function GuideView({
  channels: allChannels,
  epg,
  nowMs,
  onPlay,
  onPlayCatchup,
  resetKey,
  showPrograms = true,
  currentChannelId,
  scrollerRef,
}: {
  channels: IptvChannel[];
  epg: EpgIndex | null;
  nowMs: number;
  onPlay: (ch: IptvChannel) => void;
  onPlayCatchup?: (ch: IptvChannel, program: EpgProgram) => void;
  resetKey: string;
  showPrograms?: boolean;
  currentChannelId?: string | null;
  /** For a page that remembers how far down the guide was. */
  scrollerRef?: RefObject<HTMLDivElement | null>;
}) {
  const t = useT();
  const { visible: channels, sentinelRef, hasMore } = useLazyVisible(allChannels, resetKey);
  const ownRef = useRef<HTMLDivElement>(null);
  const scrollRef = scrollerRef ?? ownRef;
  const scrolledRef = useRef(false);
  const tvgIdCounts = useMemo(() => computeTvgIdCounts(allChannels), [allChannels]);
  const epgMapVersion = useEpgMapVersion();
  const [matchTarget, setMatchTarget] = useState<IptvChannel | null>(null);

  const programsByChannel = useMemo(() => {
    const m = new Map<string, EpgProgram[]>();
    for (const ch of channels) m.set(ch.id, epgProgramsForChannel(ch, epg, tvgIdCounts) ?? []);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channels, epg, tvgIdCounts, epgMapVersion]);

  const [colPx, setColPx] = useState<number>(loadColPx);
  const dragRef = useRef<{ startX: number; startW: number } | null>(null);
  useEffect(() => {
    try {
      localStorage.setItem(COL_KEY, String(colPx));
    } catch {}
  }, [colPx]);
  const onResizeDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startW: colPx };
  };
  const onResizeMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    setColPx(Math.min(COL_MAX, Math.max(COL_MIN, d.startW + (isRtl(e.currentTarget) ? -1 : 1) * (e.clientX - d.startX))));
  };
  const onResizeUp = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const { windowStart, windowEnd, windowMinutes } = useMemo(() => {
    const start = startOfWindow(nowMs, 60);
    const minutes = WINDOW_HOURS * 60;
    return { windowStart: start, windowEnd: start + minutes * 60_000, windowMinutes: minutes };
  }, [Math.floor(nowMs / (15 * 60_000))]);

  useEffect(() => {
    if (scrolledRef.current) return;
    if (channels.length === 0) return;
    const el = scrollRef.current;
    if (!el) return;
    const nowLeftInGrid = (nowMs - windowStart) * PX_PER_MS;
    const viewport = el.clientWidth - colPx;
    setScrolled(el, Math.max(0, Math.floor((nowLeftInGrid - viewport / 3) / SLOT_PX) * SLOT_PX));
    scrolledRef.current = true;
  }, [channels.length, windowStart, nowMs]);

  const nowOffsetPx = (nowMs - windowStart) * PX_PER_MS;
  const showNowLine = nowMs >= windowStart && nowMs < windowEnd;

  const loadingMore = (
    <div className="flex items-center gap-2 text-body text-ink-subtle">
      <Loader2 size={16} className="animate-spin" />
      {t("Loading more channels ({shown} of {total})", {
        shown: formatNumber(channels.length),
        total: formatNumber(allChannels.length),
      })}
    </div>
  );

  if (!showPrograms) {
    return (
      <div ref={scrollRef} className="min-h-0 w-[460px] max-w-full overflow-y-auto rounded-xl border border-edge-soft bg-surface">
        {channels.map((ch, i) => (
          <div key={ch.id} className="flex">
            <GuideChannelCell
              channel={ch}
              onPlay={onPlay}
              index={i}
              width={460}
              current={ch.id === currentChannelId}
            />
          </div>
        ))}
        {hasMore && (
          <div ref={sentinelRef} className="flex h-12 items-center justify-center">
            {loadingMore}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!epg && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-edge-soft bg-elevated px-4 py-2 text-body text-ink-muted">
          <Loader2 size={16} className="animate-spin text-ink-subtle" />
          {t("Loading program listings… channels are ready to play in the meantime.")}
        </div>
      )}
      <div
        ref={scrollRef}
        className="relative min-h-0 overflow-auto rounded-xl border border-edge-soft bg-surface"
      >
        <div
          className="relative"
          style={{
            width: colPx + WINDOW_PX,
            minHeight: RULER_HEIGHT_PX + channels.length * ROW_HEIGHT_PX,
          }}
        >
          <div className="sticky top-0 z-30 flex bg-surface">
            <div
              className="sticky start-0 z-40 flex items-center border-b border-e border-edge-soft bg-surface px-4"
              style={{
                width: colPx,
                height: RULER_HEIGHT_PX,
                flex: `0 0 ${colPx}px`,
              }}
            >
              <span className="text-body font-semibold text-ink-muted">{t("Channel")}</span>
              <div
                onPointerDown={onResizeDown}
                onPointerMove={onResizeMove}
                onPointerUp={onResizeUp}
                role="separator"
                aria-orientation="vertical"
                title={t("Drag to resize the channel column")}
                className="absolute end-0 top-0 z-50 h-full w-2.5 cursor-col-resize touch-none transition-colors hover:bg-accent/40 active:bg-accent/60"
              />
            </div>
            <GuideTimeRuler
              windowStart={windowStart}
              windowMinutes={windowMinutes}
              todayMs={nowMs}
              nowAt={showNowLine ? nowOffsetPx : null}
              edge={colPx}
            />
          </div>
          {showNowLine && (
            // before the rows, so it runs behind what they show
            <div
              aria-hidden
              data-now-line
              className="pointer-events-none absolute bottom-0 w-0.5 bg-danger"
              style={{ insetInlineStart: colPx + nowOffsetPx, top: RULER_HEIGHT_PX }}
            />
          )}
          {channels.map((ch, i) => {
            const programs = programsByChannel.get(ch.id) ?? [];
            return (
              <div
                key={ch.id}
                data-scroll-anchor={`channel-${ch.id}`}
                className="relative flex"
                style={{
                  height: ROW_HEIGHT_PX,
                  contentVisibility: "auto",
                  containIntrinsicSize: `${ROW_HEIGHT_PX}px`,
                }}
              >
                <GuideChannelCell
                  channel={ch}
                  onPlay={onPlay}
                  index={i}
                  width={colPx}
                  current={ch.id === currentChannelId}
                />
                <div
                  className="relative border-b border-edge-soft"
                  style={{ width: WINDOW_PX, height: ROW_HEIGHT_PX }}
                >
                  {programs.length === 0 && (
                    <div
                      className="sticky flex h-full w-fit items-center gap-3 px-4 text-body text-ink-subtle"
                      style={{ insetInlineStart: colPx }}
                    >
                      <span className="bg-surface">{t("No program info")}</span>
                      {epg && epg.byChannel.size > 0 && (
                        <button
                          onClick={() => setMatchTarget(ch)}
                          className="btn btn-sm h-8! gap-1.5! bg-raised! px-3! text-body! hover:text-ink"
                        >
                          <Link2 size={14} strokeWidth={2.2} />
                          {t("Match EPG")}
                        </button>
                      )}
                    </div>
                  )}
                  {programs.map((p) => {
                    const clip = clampDuration(p.startMs, p.endMs, windowStart, windowEnd);
                    if (!clip) return null;
                    const replayable =
                      p.endMs <= nowMs && !!onPlayCatchup && channelHasCatchup(ch);
                    return (
                      <GuideProgramBlock
                        key={`${p.startMs}-${p.endMs}-${p.title}`}
                        program={p}
                        windowStart={windowStart}
                        rowTop={0}
                        rowHeight={ROW_HEIGHT_PX}
                        nowMs={nowMs}
                        edge={colPx}
                        replayable={replayable}
                        onClick={() =>
                          replayable ? onPlayCatchup!(ch, p) : onPlay(ch)
                        }
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
          {hasMore && (
            <div ref={sentinelRef} className="sticky start-0 flex h-12 w-fit items-center px-4">
              {loadingMore}
            </div>
          )}
        </div>
      </div>
      {!hasMore && allChannels.length > channels.length && (
        <div className="mx-6 mt-3 text-center text-body text-ink-subtle">
          {t("Showing first {shown} of {total} channels. Use search or a category to narrow down.", {
            shown: formatNumber(channels.length),
            total: formatNumber(allChannels.length),
          })}
        </div>
      )}
      {matchTarget && epg && (
        <EpgMatchModal channel={matchTarget} epg={epg} onClose={() => setMatchTarget(null)} />
      )}
    </div>
  );
}
