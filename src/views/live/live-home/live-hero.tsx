import { useEffect, useState } from "react";
import { Play, Tv } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import type { IptvChannel } from "@/lib/iptv/types";
import { MultiPlayer } from "@/views/multiview/multi-player";
import { LiveBadge } from "../live-badge";
import { ProgressLine } from "../progress-line";
import { fmtClock, fmtLeft } from "./now-format";
import { hydrationKey, type NowItem } from "./use-live-home";
import { FitText } from "@/components/fit-text";

const NEXT_AFTER_MS = 9000;

export function LiveHero({
  items,
  activeIdx,
  onIdx,
  paused,
  nowMs,
  hydrations,
  onPlay,
}: {
  items: NowItem[];
  activeIdx: number;
  onIdx: (update: (i: number) => number) => void;
  paused: boolean;
  nowMs: number;
  hydrations: Map<string, Meta | null>;
  onPlay: (ch: IptvChannel) => void;
}) {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  const [failedArt, setFailedArt] = useState<ReadonlySet<string>>(new Set());
  const active = items[activeIdx];

  useEffect(() => {
    if (paused || playing || items.length < 2) return;
    const timer = window.setInterval(() => onIdx((i) => (i + 1) % items.length), NEXT_AFTER_MS);
    return () => window.clearInterval(timer);
  }, [paused, playing, items.length, onIdx]);

  useEffect(() => {
    setPlaying(false);
  }, [active?.channel.id]);

  if (!active) return null;
  const artOf = (it: NowItem) => {
    const art = hydrations.get(hydrationKey(it))?.background || it.current?.iconUrl || null;
    return art && !failedArt.has(art) ? art : null;
  };
  const { channel, current, progress } = active;
  const left = current ? fmtLeft(current.endMs, nowMs, t) : null;
  const title = current?.title || hydrations.get(hydrationKey(active))?.name || channel.name;
  const about = [title === channel.name ? null : channel.name, channel.group ? t(channel.group) : null].filter(Boolean).join(" · ");

  return (
    <section
      onClick={() => onPlay(channel)}
      className="group relative min-w-0 flex-1 cursor-pointer overflow-hidden rounded-xl bg-surface"
      style={{ isolation: "isolate" }}
    >
      {items.map((it, i) => (
        <HeroBackdrop
          key={it.channel.id}
          item={it}
          art={artOf(it)}
          visible={i === activeIdx}
          onArtError={(art) => setFailedArt((failed) => new Set(failed).add(art))}
        />
      ))}
      {channel.url && (
        <div
          className="absolute inset-0 transition-opacity duration-500"
          style={{ opacity: playing ? 1 : 0 }}
        >
          <MultiPlayer
            key={channel.id}
            url={channel.url}
            muted
            cover
            onPlaying={() => setPlaying(true)}
            onError={() => setPlaying(false)}
          />
        </div>
      )}
      {(playing || artOf(active)) && (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/40 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-canvas/70 via-transparent to-transparent rtl:bg-gradient-to-l" />
          {channel.logo && <ChannelBug key={channel.id} logo={channel.logo} />}
        </>
      )}
      <div className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-edge" />

      <div
        key={channel.id}
        className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-3 p-8"
        style={{ animation: "harbor-fade-in 420ms cubic-bezier(0.32,0.72,0.24,1) both" }}
      >
        <LiveBadge />
        <FitText as="h2" lines={2} data-no-translate className={`${playing || artOf(active) ? "max-w-[80%]" : "lg:max-w-[52%]"} font-display text-[clamp(32px,2.3vw,52px)] font-bold leading-[1.3] text-ink`}>
          {title}
        </FitText>
        {about && <p className="text-field font-medium text-ink-muted">{about}</p>}
        {current && progress != null && (
          <div className="flex w-full max-w-[520px] items-center gap-3 text-body font-medium text-ink-muted">
            <span className="shrink-0">{fmtClock(current.startMs)}</span>
            <ProgressLine value={progress} className="flex-1" />
            <span className="shrink-0">{fmtClock(current.endMs)}</span>
            {left && <span className="shrink-0 text-ink">{left}</span>}
          </div>
        )}
        <div className="mt-2 flex w-full items-center justify-between gap-4">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlay(channel);
            }}
            className="btn btn-primary"
          >
            <Play size={18} fill="currentColor" />
            {t("Play")}
          </button>
          {items.length > 1 && (
            <div className="flex">
              {items.map((it, i) => (
                <button
                  key={it.channel.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onIdx(() => i);
                  }}
                  aria-label={t("Spotlight {n}", { n: i + 1 })}
                  aria-current={i === activeIdx}
                  className="group/dot flex h-8 w-8 items-center px-1"
                >
                  <span
                    className={`h-1 w-full rounded-full transition-colors duration-300 ${
                      i === activeIdx ? "bg-ink" : "bg-ink/25 group-hover/dot:bg-ink/60"
                    }`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ChannelBug({ logo }: { logo: string }) {
  const [err, setErr] = useState(false);
  if (err) return null;
  return (
    <div className="absolute end-8 top-8 flex h-14 items-center rounded-lg bg-canvas/85 px-4">
      <img
        src={logo}
        alt=""
        draggable={false}
        onError={() => setErr(true)}
        className="max-h-8 max-w-[112px] object-contain"
      />
    </div>
  );
}

function HeroBackdrop({
  item,
  art,
  visible,
  onArtError,
}: {
  item: NowItem;
  art: string | null;
  visible: boolean;
  onArtError: (art: string) => void;
}) {
  const [logoErr, setLogoErr] = useState(false);
  const logo = item.channel.logo && !logoErr ? item.channel.logo : null;
  return (
    <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: visible ? 1 : 0 }}>
      {art ? (
        <img
          src={art}
          alt=""
          draggable={false}
          fetchPriority={visible ? "high" : "low"}
          onError={() => onArtError(art)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <>
          {logo && (
            <img
              src={logo}
              alt=""
              aria-hidden
              draggable={false}
              className="absolute inset-y-[-25%] end-[-5%] h-[150%] w-[65%] object-contain opacity-25 blur-3xl saturate-150"
            />
          )}
          <div className="absolute inset-y-0 end-0 w-4/5 bg-gradient-to-r from-surface to-transparent to-60% rtl:bg-gradient-to-l" />
          {/* no picture of the programme: the channel's own mark on the free side */}
          <div className="absolute end-0 top-0 flex h-36 w-44 items-center justify-center lg:h-[88%] lg:w-1/2">
            {logo ? (
              <img
                src={logo}
                alt=""
                draggable={false}
                onError={() => setLogoErr(true)}
                className="h-1/2 max-w-[70%] object-contain"
              />
            ) : (
              <Tv strokeWidth={1} className="h-1/2 max-h-36 w-auto text-ink-subtle/50" />
            )}
          </div>
        </>
      )}
    </div>
  );
}
