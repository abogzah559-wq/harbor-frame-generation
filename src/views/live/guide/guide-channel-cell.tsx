import { useEffect, useRef, useState } from "react";
import { Info, Play, Tv } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { useFavorites } from "@/lib/iptv/favorites";
import type { IptvChannel } from "@/lib/iptv/types";
import { HoverTooltip } from "@/components/hover-tooltip";
import { FavoriteButton } from "../favorite-button";
import { OwnText } from "../own-text";
import { CHANNEL_COL_PX, ROW_HEIGHT_PX } from "./guide-utils";

export function GuideChannelCell({
  channel,
  onPlay,
  onInfo,
  index,
  hydrated,
  current,
  width = CHANNEL_COL_PX,
}: {
  channel: IptvChannel;
  onPlay: (ch: IptvChannel) => void;
  onInfo?: (meta: Meta) => void;
  index: number;
  hydrated?: Meta | null;
  current?: boolean;
  width?: number;
}) {
  const [errored, setErrored] = useState(false);
  const t = useT();
  const favorites = useFavorites();
  const isFav = favorites.has(channel.id);
  const posterUrl = hydrated?.poster && !errored ? hydrated.poster : null;
  const logoUrl = !posterUrl && channel.logo && !errored ? channel.logo : null;
  const displayName = hydrated?.name?.trim() || channel.name;
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (current) rowRef.current?.scrollIntoView({ block: "center", inline: "nearest" });
  }, [current]);
  return (
    <div
      ref={rowRef}
      className="sticky start-0 z-20 flex items-center gap-2 border-b border-e border-edge-soft bg-surface pe-2 ps-4 after:pointer-events-none after:absolute after:inset-y-0 after:start-full after:w-3 after:bg-gradient-to-r after:from-surface after:to-transparent rtl:after:bg-gradient-to-l"
      style={{ width, height: ROW_HEIGHT_PX, flex: `0 0 ${width}px` }}
    >
      {current && <span className="pointer-events-none absolute inset-0 bg-accent/[0.08]" />}
      {current && <span className="pointer-events-none absolute inset-y-0 start-0 w-[3px] bg-accent" />}
      <HoverTooltip
        label={displayName}
        sublabel={channel.group}
        className="flex min-w-0 flex-1"
      >
        <button
          onClick={() => onPlay(channel)}
          className="flex w-full min-w-0 items-center gap-3 text-start transition-opacity hover:opacity-85"
        >
          <span
            className={`w-8 shrink-0 text-body font-medium ${
              current ? "text-accent" : "text-ink-subtle"
            }`}
          >
            {String(index + 1).padStart(3, "0")}
          </span>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-raised">
            {posterUrl ? (
              <img
                src={posterUrl}
                alt=""
                draggable={false}
                loading="lazy"
                onError={() => setErrored(true)}
                className="h-full w-full object-cover"
              />
            ) : logoUrl ? (
              <img
                src={logoUrl}
                alt=""
                draggable={false}
                loading="lazy"
                onError={() => setErrored(true)}
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <Tv size={18} strokeWidth={1.7} className="text-ink-subtle" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <OwnText className={`text-label font-semibold ${current ? "text-accent" : "text-ink"}`}>{displayName}</OwnText>
            {current ? (
              <span className="flex min-w-0 items-center gap-1.5 text-caption font-semibold text-accent">
                <Play size={10} fill="currentColor" strokeWidth={0} className="shrink-0" />
                <span dir="auto" className="truncate">
                  {t("Now playing")}
                  {channel.group ? ` · ${t(channel.group)}` : ""}
                </span>
              </span>
            ) : channel.group ? (
              <span className="truncate text-caption text-ink-subtle">{t(channel.group)}</span>
            ) : null}
          </div>
        </button>
      </HoverTooltip>
      <FavoriteButton
        active={isFav}
        onToggle={() => favorites.toggle(channel)}
        size={18}
        variant="inline"
      />
      {hydrated && onInfo && (
        <button
          onClick={() => onInfo(hydrated)}
          aria-label={t("Open details")}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
        >
          <Info size={16} strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}
