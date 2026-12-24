import { t } from "@/lib/i18n";
import { ArrowDownToLine, Play } from "lucide-react";
import { AddonLogo } from "@/components/addon-logo";
import { CopyLinkButton, resolveStreamLink } from "@/components/player/copy-link-button";
import { FormatBadge, streamBadges } from "@/components/format-badge";
import { HostMatchChip } from "@/components/host-match-chip";
import { SourceLines } from "@/components/source-lines";
import { useSettings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";
import { EditionChip } from "./edition-chip";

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
  const full = settings.fullStreamDescription;
  const addonName = stream.addonName ?? "Source";
  const headline = stream.name?.trim() || addonName;
  const rawDescription = stream.title?.trim() || stream.description?.trim() || "";
  const description = full ? rawDescription : condenseDescription(rawDescription);
  const badges = settings.showQualityBadge ? streamBadges(stream) : [];
  const link = resolveStreamLink(stream);
  return (
    <div
      className={`flex items-center gap-5 rounded-lg border px-5 py-4 transition-colors ${
        failed ? "border-danger/40 bg-danger/5" : "border-edge-soft bg-elevated hover:bg-raised"
      }`}
    >
      <AddonLogo addonId={stream.addonId} addonName={addonName} manifestLogo={addonLogo} size="tile" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="source-text whitespace-pre-line text-field font-semibold leading-snug text-ink">
          <SourceLines text={t(headline)} />
        </p>
        {description && (
          <p className={`source-text whitespace-pre-line break-words text-label leading-relaxed text-ink-muted${full ? "" : " line-clamp-3"}`}>
            <SourceLines text={description} />
          </p>
        )}
        {(badges.length > 0 || match || stream.edition) && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <HostMatchChip match={match} />
            {badges.map((k) => (
              <FormatBadge key={k} kind={k} size="sm" />
            ))}
            <EditionChip stream={stream} />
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

function condenseDescription(text: string): string {
  if (!text) return "";
  const [first, ...rest] = text.split("\n");
  const head = first.length > 90 ? first.slice(0, 90).trimEnd() + "…" : first;
  return [head, ...rest].join("\n");
}
