import { t } from "@/lib/i18n";
import { Play } from "lucide-react";
import type { SyncState } from "@/lib/together/protocol";
import { episodeLabel } from "@/lib/i18n/format";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";

export function ReturnToVideo({ media, onReturn }: { media: SyncState; onReturn: () => void }) {
  return (
    <button
      onClick={onReturn}
      className="group flex items-center gap-3 rounded-xl border border-accent/40 bg-accent/10 p-2 text-start transition-colors hover:bg-accent/15"
    >
      <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded-md bg-canvas/60 ring-1 ring-edge-soft/60">
        {media.posterUrl ? (
          <PictureImg
            src={media.posterUrl}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-canvas to-elevated" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-micro font-semibold text-accent">
          {t("Now watching")}
        </span>
        <FitText data-no-translate className="text-label font-semibold text-ink">
          {media.mediaTitle ?? t("Untitled")}
        </FitText>
        {media.episode && (
          <span className="text-caption text-ink-subtle">
            {episodeLabel(media.episode.imdbSeason ?? media.episode.season, media.episode.imdbEpisode ?? media.episode.episode)}
          </span>
        )}
      </div>
      <span className="me-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-canvas transition-transform group-hover:scale-105">
        <Play size={14} strokeWidth={2.4} className="translate-x-px" />
      </span>
    </button>
  );
}
