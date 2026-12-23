import { useState } from "react";
import { Tv } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { IptvChannel } from "@/lib/iptv/types";
import { OwnText } from "../own-text";
import { ProgressLine } from "../progress-line";
import { channelNumber, fmtClock } from "./now-format";
import type { NowItem } from "./use-live-home";

export function GuideCard({ item, onPlay }: { item: NowItem; onPlay: (ch: IptvChannel) => void }) {
  const t = useT();
  const { channel, current, next, progress } = item;
  const [err, setErr] = useState(false);
  const logo = channel.logo && !err ? channel.logo : null;
  const chno = channelNumber(channel.attrs);
  return (
    <button
      type="button"
      data-art={current?.iconUrl || channel.logo || ""}
      onClick={() => onPlay(channel)}
      title={channel.name}
      className="flex h-[136px] w-full flex-col rounded-xl border border-edge-soft bg-elevated p-4 text-start transition-colors duration-150 hover:border-edge hover:bg-raised"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-canvas">
          {logo ? (
            <img
              src={logo}
              alt=""
              draggable={false}
              loading="lazy"
              onError={() => setErr(true)}
              className="h-full w-full object-contain p-1"
            />
          ) : (
            <Tv size={20} strokeWidth={1.7} className="text-ink-subtle" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <OwnText className="text-field font-semibold text-ink">{current?.title || channel.name}</OwnText>
          <span className="flex min-w-0 items-center gap-2 text-body text-ink-muted">
            {chno && <span className="shrink-0 text-ink-subtle">{chno}</span>}
            <OwnText>{channel.name}</OwnText>
          </span>
        </span>
      </span>
      {progress != null && <ProgressLine value={progress} className="mt-3 w-full" />}
      <span className="mt-auto flex w-full min-w-0 gap-1.5 text-body text-ink-subtle">
        {next ? (
          <>
            <span className="shrink-0 font-medium text-ink-muted">{t("Next {time}", { time: fmtClock(next.startMs) })} ·</span>
            <OwnText>{next.title}</OwnText>
          </>
        ) : (
          <span className="truncate">{(channel.group && t(channel.group)) || t("Live channel")}</span>
        )}
      </span>
    </button>
  );
}
