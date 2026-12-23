import { useState } from "react";
import { Tv } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import { usePosterChain } from "@/components/poster";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { IptvChannel } from "@/lib/iptv/types";
import { OwnText } from "../own-text";
import { ProgressLine } from "../progress-line";
import { fmtLeft } from "./now-format";
import { hydrationKey, type NowItem } from "./use-live-home";

/** What is on the channels of the large picture, one line for each. */
export function MoreOnNow({
  items,
  activeIdx,
  nowMs,
  hydrations,
  onPlay,
}: {
  items: NowItem[];
  activeIdx: number;
  nowMs: number;
  hydrations: Map<string, Meta | null>;
  onPlay: (ch: IptvChannel) => void;
}) {
  const t = useT();
  return (
    <div
      aria-label={t("On now")}
      className="flex w-[34%] min-w-[300px] max-w-[680px] shrink-0 flex-col divide-y divide-edge-soft overflow-y-auto rounded-xl border border-edge bg-surface [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {items.map((it, i) => (
        <Pick
          key={it.channel.id}
          item={it}
          active={i === activeIdx}
          nowMs={nowMs}
          hydrated={hydrations.get(hydrationKey(it)) ?? null}
          onPlay={onPlay}
        />
      ))}
    </div>
  );
}

function Pick({
  item,
  active,
  nowMs,
  hydrated,
  onPlay,
}: {
  item: NowItem;
  active: boolean;
  nowMs: number;
  hydrated: Meta | null;
  onPlay: (ch: IptvChannel) => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { channel, current, progress } = item;
  const [logoErr, setLogoErr] = useState(false);
  const poster = usePosterChain(
    settings.rpdbKey,
    hydrated?.id ?? "",
    hydrated?.poster ?? undefined,
    hydrated?.type === "series" ? "series" : "movie",
  );
  const title = current?.title || hydrated?.name || channel.name;
  const left = current ? fmtLeft(current.endMs, nowMs, t) : null;
  return (
    <button
      data-art={hydrated?.background || hydrated?.poster || channel.logo || ""}
      onClick={() => onPlay(channel)}
      title={channel.name}
      className={`relative flex min-h-16 max-h-28 flex-1 items-center gap-4 px-4 text-start transition-colors duration-150 ${
        active ? "bg-raised" : "hover:bg-elevated"
      }`}
    >
      <span
        className={`absolute inset-y-3 start-0 w-[3px] rounded-full bg-ink transition-opacity duration-300 ${active ? "opacity-100" : "opacity-0"}`}
      />
      <span className="relative flex h-12 w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-canvas">
        {poster.src ? (
          <img src={poster.src} alt="" draggable={false} loading="lazy" onError={poster.onError} className="h-full w-full object-cover" />
        ) : channel.logo && !logoErr ? (
          <img
            src={channel.logo}
            alt=""
            draggable={false}
            loading="lazy"
            onError={() => setLogoErr(true)}
            className="h-full w-full object-contain px-2 pb-3 pt-1.5"
          />
        ) : (
          <Tv size={20} strokeWidth={1.7} className="text-ink-subtle" />
        )}
        {progress != null && <ProgressLine value={progress} className="absolute inset-x-1.5 bottom-1.5" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <OwnText className="text-field font-semibold text-ink">{title}</OwnText>
        <span className="flex min-w-0 items-center gap-2 text-body text-ink-muted">
          <OwnText>{title === channel.name ? (channel.group ? t(channel.group) : t("Live channel")) : channel.name}</OwnText>
          {left && <span className="ms-auto shrink-0">{left}</span>}
        </span>
      </span>
    </button>
  );
}
