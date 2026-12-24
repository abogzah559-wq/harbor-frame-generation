import { FormatBadge, streamBadges } from "@/components/format-badge";
import { useSettings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";
import { anyStreamCached } from "@/views/play-picker/picker-utils";
import { ReadyChip, StreamFacts, StreamFile, StreamQuality } from "@/views/play-picker/stream-facts";

export function StreamPill({ stream, onPick }: { stream: ScoredStream; onPick: () => void }) {
  const { settings } = useSettings();
  const badges = settings.showQualityBadge ? streamBadges(stream) : [];
  return (
    <button
      type="button"
      data-source
      onClick={onPick}
      className="flex w-full flex-col gap-1.5 rounded-xl bg-elevated/40 px-3 py-3 text-start ring-1 ring-edge-soft/40 transition-colors hover:bg-raised hover:ring-edge"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <StreamQuality stream={stream} className="text-label" />
        {anyStreamCached(stream) && <ReadyChip />}
        {badges.slice(0, 3).map((k) => (
          <FormatBadge key={k} kind={k} size="sm" />
        ))}
      </div>
      <StreamFacts stream={stream} />
      <div className="flex w-full flex-col gap-0.5 text-caption leading-relaxed text-ink-subtle">
        <StreamFile stream={stream} full={settings.fullStreamDescription} />
      </div>
    </button>
  );
}
