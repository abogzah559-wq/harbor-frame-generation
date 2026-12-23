import { FormatBadge, streamBadges } from "@/components/format-badge";
import type { ScoredStream } from "@/lib/streams/types";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";

export function StreamPill({
  stream,
  cached,
  onPick,
}: {
  stream: ScoredStream;
  cached: boolean;
  onPick: () => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  void cached;
  const headline = stream.name?.trim() || stream.parsedTitle || stream.title || stream.addonName || t("Source");
  const description = stream.title?.trim() || stream.description?.trim() || "";
  const badges = settings.showQualityBadge ? streamBadges(stream) : [];
  return (
    <button
      onClick={onPick}
      className="group flex w-full items-start gap-3 rounded-xl bg-elevated/40 px-3 py-2.5 text-start ring-1 ring-edge-soft/40 transition-colors hover:bg-raised hover:ring-edge"
    >
      <div className="flex flex-1 flex-col gap-1.5 min-w-0">
        <div className="flex items-center gap-2">
          {badges.slice(0, 3).map((k) => (
            <FormatBadge key={k} kind={k} size="sm" />
          ))}
          <p className="source-text min-w-0 whitespace-pre-line text-label font-semibold leading-snug text-ink">
            {t(headline)}
          </p>
        </div>
        {description && (
          <p className="source-text whitespace-pre-line text-body leading-snug text-ink-muted">
            {description}
          </p>
        )}
      </div>
    </button>
  );
}
