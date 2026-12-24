import { ArrowDownToLine, Play } from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import { FormatBadge, streamBadges } from "@/components/format-badge";
import { HostMatchChip } from "@/components/host-match-chip";
import { CopyLinkButton, resolveStreamLink } from "@/components/player/copy-link-button";
import { t } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";
import { EditionChip } from "./edition-chip";
import { anyStreamCached } from "./picker-utils";
import { ReadyChip, StreamFacts, StreamFile, StreamQuality } from "./stream-facts";

export function StremioRow({
  stream,
  failed,
  addonLogo,
  match = null,
  onPlay,
  download = false,
  first = false,
}: {
  stream: ScoredStream;
  failed: boolean;
  addonLogo: string | null;
  match?: "same" | "close" | null;
  onPlay: () => void;
  download?: boolean;
  /** The best one, on top of the list. */
  first?: boolean;
}) {
  const { settings } = useSettings();
  const addonName = stream.addonName ?? t("Addon");
  const badges = settings.showQualityBadge ? streamBadges(stream) : [];
  const link = resolveStreamLink(stream);
  return (
    <div
      data-source
      className={`flex items-center gap-5 rounded-lg border px-5 py-4 transition-colors ${
        failed ? "border-danger/40 bg-danger/5" : "border-edge-soft bg-elevated hover:bg-raised"
      }`}
    >
      <AddonLogo addonId={stream.addonId} addonName={addonName} manifestLogo={addonLogo} size="tile" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <StreamQuality stream={stream} className="text-field" />
          {anyStreamCached(stream) && <ReadyChip />}
          <EditionChip stream={stream} />
          <HostMatchChip match={match} />
        </div>
        <StreamFacts stream={stream} />
        <div className="flex flex-col gap-0.5 text-caption leading-relaxed text-ink-subtle">
          <p>
            <bdi>{addonName}</bdi>
          </p>
          <StreamFile stream={stream} full={settings.fullStreamDescription} />
        </div>
        {badges.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {badges.map((k) => (
              <FormatBadge key={k} kind={k} size="sm" />
            ))}
          </div>
        )}
        {failed && (
          <p className="text-label font-medium text-danger">{t("Unavailable, try another.")}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {link && <CopyLinkButton url={link} size={16} className="h-11 w-11" />}
        <button
          type="button"
          onClick={onPlay}
          aria-label={download ? t("Download") : t("Play")}
          className={`btn btn-icon ${first ? "btn-accent" : "btn-glass"}`}
        >
          {download ? <ArrowDownToLine size={19} /> : <Play size={18} fill="currentColor" strokeWidth={0} className="translate-x-px" />}
        </button>
      </div>
    </div>
  );
}
