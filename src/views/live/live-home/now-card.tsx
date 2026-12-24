import { useState } from "react";
import { Play, Tv } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import type { IptvChannel } from "@/lib/iptv/types";
import { OwnText } from "../own-text";
import { ProgressLine } from "../progress-line";
import { channelNumber, fmtLeft } from "./now-format";
import type { NowItem } from "./use-live-home";

export function NowCard({
  item,
  hydrated,
  inGuide,
  onPlay,
}: {
  item: NowItem;
  hydrated?: Meta | null;
  /** The other channels have a programme guide: say when this one is not in it. */
  inGuide: boolean;
  onPlay: (ch: IptvChannel) => void;
}) {
  const t = useT();
  const { channel, current, progress } = item;
  const [artErr, setArtErr] = useState(false);
  const [logoErr, setLogoErr] = useState(false);
  const backdrop = hydrated?.background || current?.iconUrl || null;
  const art = backdrop && !artErr ? backdrop : null;
  const logo = channel.logo && !logoErr ? channel.logo : null;
  const chno = channelNumber(channel.attrs);
  const title = current?.title || hydrated?.name || channel.name;
  const left = current ? fmtLeft(current.endMs, Date.now(), t) : null;

  return (
    <button
      type="button"
      data-art={backdrop || channel.logo || ""}
      onClick={() => onPlay(channel)}
      aria-label={t("Play {name}", { name: channel.name })}
      className="group/now relative flex aspect-[16/9] w-full flex-col justify-end overflow-hidden rounded-xl border border-edge-soft bg-elevated text-start transition-colors duration-200 hover:border-edge"
    >
      {art ? (
        <img
          src={art}
          alt=""
          draggable={false}
          loading="lazy"
          onError={() => setArtErr(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover/now:scale-[1.04]"
        />
      ) : (
        <span className="absolute inset-x-0 bottom-[38%] top-0 flex items-center justify-center p-4 text-ink-subtle">
          {logo ? (
            <img
              src={logo}
              alt=""
              draggable={false}
              loading="lazy"
              onError={() => setLogoErr(true)}
              className="h-[72%] max-w-[70%] object-contain transition-transform duration-300 group-hover/now:scale-[1.05]"
            />
          ) : (
            <Tv size={40} strokeWidth={1.5} />
          )}
        </span>
      )}
      {art && <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/45 to-transparent" />}

      <span className="absolute end-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-ink text-canvas opacity-0 transition-opacity duration-200 group-hover/now:opacity-100">
        <Play size={16} fill="currentColor" />
      </span>

      <span className="relative z-10 flex w-full flex-col gap-0.5 p-4">
        <span className="flex min-w-0 items-center gap-2 text-body font-medium text-ink-muted">
          {chno && <span className="shrink-0">{chno}</span>}
          {art && logo && (
            <img
              src={logo}
              alt=""
              draggable={false}
              onError={() => setLogoErr(true)}
              className="h-5 w-auto max-w-[56px] object-contain"
            />
          )}
          {title === channel.name ? (channel.group ? t(channel.group) : t("Live channel")) : <OwnText>{channel.name}</OwnText>}
        </span>
        <OwnText className="text-field font-semibold text-ink">{title}</OwnText>
        {progress != null ? (
          <span className="mt-1 flex items-center gap-3">
            <ProgressLine value={progress} className="flex-1" />
            {left && <span className="shrink-0 text-caption font-medium text-ink-muted">{left}</span>}
          </span>
        ) : (
          inGuide && <span className="mt-1 truncate text-caption text-ink-subtle">{t("No program info")}</span>
        )}
      </span>
    </button>
  );
}
