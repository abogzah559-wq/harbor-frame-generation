import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link2, Tv } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { findCurrent } from "@/lib/iptv/xmltv";
import { LiveBadge } from "../live-badge";
import { fmtLeft } from "../live-home/now-format";
import { OwnText } from "../own-text";
import { ProgressLine } from "../progress-line";
import { GuideChannelCell } from "./guide-channel-cell";
import { dayHint } from "./guide-time-ruler";
import { formatTimeLabel } from "./guide-utils";
import { FitText } from "@/components/fit-text";

/** The pointer rests this long on a channel before its programmes are shown, so that
 *  crossing the list does not draw every one of them. */
const REST_MS = 120;
const MAX_COMING = 24;

/** The channels one under the other, and beside them what the chosen one shows. */
export function GuideChannelList({
  channels,
  programsOf,
  nowMs,
  currentChannelId,
  nowAbove = false,
  scrollRef,
  onPlay,
  onMatch,
  end,
}: {
  channels: IptvChannel[];
  programsOf: (ch: IptvChannel) => EpgProgram[];
  nowMs: number;
  currentChannelId?: string | null;
  /** What is on that channel now is already said above the list. */
  nowAbove?: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  onPlay: (ch: IptvChannel) => void;
  /** Undefined while there is no guide to match a channel with. */
  onMatch?: (ch: IptvChannel) => void;
  end: ReactNode;
}) {
  const [pickedId, setPickedId] = useState(currentChannelId);
  const picked = channels.find((c) => c.id === pickedId) ?? channels[0];
  const restRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(restRef.current), []);

  return (
    <div className="flex min-h-0 flex-1 gap-4">
      <div
        ref={scrollRef}
        className="min-h-0 w-[clamp(300px,40%,620px)] shrink-0 overflow-y-auto overflow-x-hidden rounded-xl border border-edge-soft bg-surface"
      >
        {channels.map((ch, i) => (
          <div
            key={ch.id}
            data-scroll-anchor={`channel-${ch.id}`}
            className="flex"
            onMouseEnter={() => {
              restRef.current = window.setTimeout(() => setPickedId(ch.id), REST_MS);
            }}
            onMouseLeave={() => window.clearTimeout(restRef.current)}
            onFocus={() => setPickedId(ch.id)}
          >
            <GuideChannelCell
              channel={ch}
              onPlay={onPlay}
              index={i}
              width="100%"
              current={ch.id === currentChannelId}
              picked={ch.id === picked.id}
            />
          </div>
        ))}
        {end}
      </div>
      <ChannelPrograms key={picked.id} channel={picked} programs={programsOf(picked)} nowMs={nowMs} onMatch={onMatch} nowAbove={nowAbove && picked.id === currentChannelId} />
    </div>
  );
}

function ChannelPrograms({
  channel,
  programs,
  nowMs,
  onMatch,
  nowAbove,
}: {
  channel: IptvChannel;
  programs: EpgProgram[];
  nowMs: number;
  onMatch?: (ch: IptvChannel) => void;
  nowAbove: boolean;
}) {
  const t = useT();
  const [logoFailed, setLogoFailed] = useState(false);
  const { current } = findCurrent(programs, nowMs);
  const coming = programs.filter((p) => p.startMs > nowMs).slice(0, MAX_COMING);

  return (
    <section
      aria-label={channel.name}
      className="flex min-w-0 flex-1 flex-col overflow-y-auto rounded-xl border border-edge-soft bg-surface"
    >
      <header className="flex shrink-0 items-center gap-4 px-6 py-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-raised text-ink-subtle">
          {channel.logo && !logoFailed ? (
            <img src={channel.logo} alt="" draggable={false} onError={() => setLogoFailed(true)} className="h-full w-full object-contain p-1" />
          ) : (
            <Tv size={22} strokeWidth={1.7} />
          )}
        </span>
        <div className="flex min-w-0 flex-col">
          <OwnText className="text-heading font-bold text-ink">{channel.name}</OwnText>
          {channel.group && <FitText className="text-body text-ink-muted">{t(channel.group)}</FitText>}
        </div>
      </header>

      {!current && coming.length === 0 && (
        <div className="empty-state min-h-0! flex-1">
          <p>{t("No program info")}</p>
          {onMatch && (
            <button type="button" onClick={() => onMatch(channel)} className="btn btn-sm">
              <Link2 size={16} />
              {t("Match EPG")}
            </button>
          )}
        </div>
      )}

      {current && !(nowAbove && coming.length > 0) && (
        <div className="mx-6 mb-2 flex shrink-0 flex-col gap-2 rounded-lg bg-elevated p-5">
          <div className="flex items-center justify-between gap-3 text-body text-ink-muted">
            <LiveBadge />
            {fmtLeft(current.endMs, nowMs, t)}
          </div>
          <h3 dir="auto" data-no-translate className="text-heading font-bold text-ink">{current.title}</h3>
          <span className="text-label text-ink-muted">{`${formatTimeLabel(current.startMs)} – ${formatTimeLabel(current.endMs)}`}</span>
          {current.description && (
            <p dir="auto" className="text-label text-ink-muted">{current.description}</p>
          )}
          <ProgressLine value={(nowMs - current.startMs) / (current.endMs - current.startMs)} className="mt-1" />
        </div>
      )}

      {coming.length > 0 && (
        <div className="px-6 pb-4">
          <h4 className="py-3 text-label font-semibold text-ink-muted">{t("Up next")}</h4>
          <ol className="flex flex-col divide-y divide-edge-soft border-t border-edge-soft">
            {coming.map((p, i) => {
              const day = dayHint(p.startMs, nowMs);
              const newDay = day !== dayHint(i > 0 ? coming[i - 1].startMs : nowMs, nowMs);
              return (
                <li key={`${p.startMs}-${p.title}`} className="flex gap-4 py-3">
                  <span className="flex w-20 shrink-0 flex-col text-label font-semibold text-ink">
                    {formatTimeLabel(p.startMs)}
                    {newDay && <span className="text-caption font-medium text-ink-subtle">{day}</span>}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <FitText lines={2} data-no-translate className="text-label font-semibold text-ink">{p.title}</FitText>
                    {p.description && <span dir="auto" className="line-clamp-2 text-body text-ink-muted">{p.description}</span>}
                  </span>
                  <span className="shrink-0 text-body text-ink-subtle">
                    {t("{n} min", { n: Math.round((p.endMs - p.startMs) / 60_000) })}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
