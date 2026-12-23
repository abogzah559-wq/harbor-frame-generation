import { useRef, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { IptvChannel } from "@/lib/iptv/types";
import { LiveHero } from "./live-hero";
import { MoreOnNow } from "./more-on-now";
import type { NowItem } from "./use-live-home";

/** The large picture and, beside it, the list of the channels it goes through. */
export function LiveStage({
  items,
  nowMs,
  hydrations,
  onPlay,
}: {
  items: NowItem[];
  nowMs: number;
  hydrations: Map<string, Meta | null>;
  onPlay: (ch: IptvChannel) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const key = items.map((i) => i.channel.id).join("|");
  const shownKey = useRef(key);
  if (shownKey.current !== key) {
    shownKey.current = key;
    if (idx !== 0) setIdx(0);
  }
  const activeIdx = Math.min(idx, items.length - 1);

  return (
    <div
      className="flex h-[clamp(384px,42vh,640px)] gap-5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <LiveHero
        items={items}
        activeIdx={activeIdx}
        onIdx={setIdx}
        paused={paused}
        nowMs={nowMs}
        hydrations={hydrations}
        onPlay={onPlay}
      />
      {items.length > 1 && (
        <MoreOnNow items={items} activeIdx={activeIdx} nowMs={nowMs} hydrations={hydrations} onPlay={onPlay} />
      )}
    </div>
  );
}
