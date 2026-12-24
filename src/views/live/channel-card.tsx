import { useState } from "react";
import { Info, Pin, Tv } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import { useFavorites } from "@/lib/iptv/favorites";
import { togglePin, usePinnedOrder } from "@/lib/iptv/pins";
import type { EpgProgram, IptvChannel } from "@/lib/iptv/types";
import { useT, t, t as uiText } from "@/lib/i18n";
import { HoverTooltip } from "@/components/hover-tooltip";
import { FavoriteButton } from "./favorite-button";
import { OwnText } from "./own-text";
import { ProgressLine } from "./progress-line";

function formatRemaining(
  t: (key: string, vars?: Record<string, string | number>) => string,
  ms: number,
): string {
  const totalMin = Math.ceil(ms / 60_000);
  if (totalMin >= 60) {
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return m ? t("{h}h {m}m left", { h, m }) : t("{h}h left", { h });
  }
  return t("{m}m left", { m: Math.max(1, totalMin) });
}

export function ChannelCard({
  channel,
  onPlay,
  onInfo,
  active,
  current,
  next,
  now,
  hydrated,
  inGuide = false,
}: {
  channel: IptvChannel;
  onPlay: (ch: IptvChannel) => void;
  onInfo?: (meta: Meta) => void;
  active?: boolean;
  current?: EpgProgram | null;
  next?: EpgProgram | null;
  now?: number;
  hydrated?: Meta | null;
  /** The other channels have a programme guide: say when this one is not in it. */
  inGuide?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const t = useT();
  const favorites = useFavorites();
  const isFav = favorites.has(channel.id);
  const pinned = usePinnedOrder();
  const isChannelPinned = pinned.includes(channel.id);
  const posterUrl = hydrated?.poster && !errored ? hydrated.poster : null;
  const logoUrl = !posterUrl && channel.logo && !errored ? channel.logo : null;
  const displayName = hydrated?.name?.trim() || channel.name;
  const progress =
    current && now && current.endMs > current.startMs
      ? Math.max(0, Math.min(1, (now - current.startMs) / (current.endMs - current.startMs)))
      : null;
  const timeLeft =
    current && now && current.endMs > now ? formatRemaining(t, current.endMs - now) : null;
  return (
    <div
      data-scroll-anchor={`channel-${channel.id}`}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: posterUrl ? "212px 260px" : "212px 210px",
      }}
      className={`group relative flex w-full flex-col items-stretch overflow-hidden rounded-xl border bg-elevated transition-colors duration-150 ${
        active
          ? "border-ink/45 bg-raised"
          : "border-edge-soft hover:border-edge hover:bg-raised"
      }`}
    >
      <button
        type="button"
        onClick={() => onPlay(channel)}
        aria-label={t("Play {name}", { name: displayName })}
        className="flex w-full flex-1 flex-col items-stretch text-start"
      >
        <div
          className={`relative flex shrink-0 items-center justify-center p-4 ${
            posterUrl ? "h-[160px] bg-canvas" : "h-[clamp(104px,6.2vw,152px)] bg-surface"
          }`}
        >
          {posterUrl ? (
            <>
              {!loaded && <div className="absolute inset-0 bg-canvas/60" />}
              <img
                src={posterUrl}
                alt=""
                draggable={false}
                loading="lazy"
                onLoad={() => setLoaded(true)}
                onError={() => setErrored(true)}
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
                  loaded ? "opacity-100" : "opacity-0"
                }`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-canvas/85 via-canvas/0 to-transparent" />
            </>
          ) : logoUrl ? (
              <img
                src={logoUrl}
                alt=""
                draggable={false}
                loading="lazy"
                onLoad={() => setLoaded(true)}
                onError={() => setErrored(true)}
                className={`h-full max-w-[80%] object-contain transition-opacity duration-200 ${
                  loaded ? "opacity-100" : "opacity-0"
                }`}
              />
          ) : (
            <Tv size={36} strokeWidth={1.4} className="text-ink-subtle" />
          )}
        </div>
        <div className="flex w-full flex-1 flex-col px-4 pb-3.5 pt-3">
          <HoverTooltip label={displayName} sublabel={current ? channel.group : null} repeats side="top" className="min-w-0">
            <OwnText className="text-field font-semibold text-ink">{displayName}</OwnText>
          </HoverTooltip>
          {current ? (
            <>
              <OwnText className="text-body text-ink-muted">{current.title}</OwnText>
              {progress != null && (
                <div className="mt-1 flex items-center gap-3">
                  <ProgressLine value={progress} className="flex-1" />
                  {timeLeft && <span className="shrink-0 text-caption font-medium text-ink-muted">{timeLeft}</span>}
                </div>
              )}
              {next && (
                <div className="mt-1 flex min-w-0 gap-1 text-caption text-ink-subtle">
                  <span className="shrink-0">{t("Next:")}</span>
                  <OwnText>{next.title}</OwnText>
                </div>
              )}
            </>
          ) : (
            <>
              {channel.group && <div className="truncate text-body text-ink-muted">{uiText(channel.group)}</div>}
              {(inGuide || !channel.group) && (
                <div className="mt-auto truncate text-caption text-ink-subtle">{t("No program info")}</div>
              )}
            </>
          )}
        </div>
      </button>
      {/* in the two corners, so that the logo between them stays free */}
      {onInfo && (
        <button
          type="button"
          onClick={() => onInfo(hydrated ?? channelMeta(channel))}
          aria-label={t("Open details")}
          title={t("Open details")}
          className="absolute start-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-canvas/85 text-ink opacity-0 transition-opacity duration-150 hover:bg-canvas focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Info size={16} strokeWidth={2.2} />
        </button>
      )}
      <div className="absolute end-2 top-2 z-10 flex flex-col-reverse gap-1">
        <button
          type="button"
          onClick={() => togglePin(channel.id)}
          aria-label={isChannelPinned ? t("Unpin channel") : t("Pin to top")}
          title={isChannelPinned ? t("Unpin channel") : t("Pin to top")}
          className={`flex h-8 w-8 items-center justify-center rounded-full transition-opacity duration-150 ${
            isChannelPinned
              ? "bg-accent text-canvas opacity-100"
              : "bg-canvas/85 text-ink opacity-0 hover:bg-canvas focus-visible:opacity-100 group-hover:opacity-100"
          }`}
        >
          <Pin size={16} strokeWidth={2.2} className={isChannelPinned ? "fill-current" : ""} />
        </button>
        <FavoriteButton
          active={isFav}
          onToggle={() => favorites.toggle(channel)}
          size={16}
        />
      </div>
    </div>
  );
}

function channelMeta(ch: IptvChannel): Meta {
  return {
    id: `iptv:${ch.id}`,
    type: "tv",
    name: ch.name,
    poster: ch.logo ?? undefined,
    logo: ch.logo ?? undefined,
    background: ch.logo ?? undefined,
    description: ch.group ? `${t("Live channel")} · ${ch.group}` : t("Live channel"),
    releaseInfo: t("Live"),
  };
}
