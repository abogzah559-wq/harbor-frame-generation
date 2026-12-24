import { FitText } from "@/components/fit-text";
import { untilArabic, useArabicEpisode } from "@/lib/arabic-text";
import { Poster } from "@/components/poster";
import type { Meta } from "@/lib/cinemeta";
import { formatAirDate } from "@/lib/dates";
import type { KitsuEpisode } from "@/lib/providers/kitsu";
import { useSettings } from "@/lib/settings";
import { SPOILER_TEXT_CLASS, SPOILER_THUMB_CLASS, type SpoilerMask } from "@/lib/spoilers";
import { useView } from "@/lib/view";
import { useT, timeAgo } from "@/lib/i18n";
import { FillerBadge, UpcomingBadge } from "../badges";
import { EpisodeNumber, EpisodePageButton, EpisodePlayMark, EpisodeProgress, EpisodeRatingMark, EpisodeWatched } from "../episode-marks";
import { EpisodeDownloadButton } from "../episode-download-button";
import { isUpcomingDate, playEpisodeOf } from "../helpers";

export function AnimeEpisodeRow({
  meta,
  ep: given,
  progress,
  spoiler,
  onContextMenu,
  metaForEp,
}: {
  meta: Meta;
  ep: KitsuEpisode;
  progress: { ratio: number; watched: boolean; startedAt: number };
  spoiler?: SpoilerMask;
  onContextMenu?: (
    e: React.MouseEvent,
    season: number,
    episode: number,
    watched: boolean,
    sourceMetaId?: string,
  ) => void;
  metaForEp?: (ep: KitsuEpisode) => Meta;
}) {
  const ep = useArabicEpisode(given);
  const t = useT();
  const { openPicker } = useView();
  const { settings } = useSettings();
  const epMeta = metaForEp ? metaForEp(ep) : meta;
  const watchedAgo = progress.startedAt > 0 ? timeAgo(progress.startedAt) : "";
  const playEpisode = playEpisodeOf(ep);
  return (
    <div
      data-ep={ep.number}
      data-no-card-ring
      onContextMenu={(e) =>
        onContextMenu?.(e, ep.seasonNumber || 1, ep.number, progress.watched, ep.sourceMetaId)
      }
      className="group -mx-4 flex items-center gap-2 rounded-lg px-4 py-4 transition-colors hover:bg-elevated"
    >
      <button
        onClick={() => openPicker(epMeta, playEpisode, { autoPlay: settings.instantPlay })}
        className="flex min-w-0 flex-1 items-center gap-6 text-start"
      >
        <div className="relative w-[clamp(200px,13vw,280px)] shrink-0 overflow-hidden rounded-lg">
          <div className={spoiler?.thumb ? SPOILER_THUMB_CLASS : undefined}>
            <Poster src={ep.thumbnail ?? undefined} seed={String(ep.id)} ratio="landscape" fallbacks={[ep.thumbnailFallback, meta.background]} />
          </div>
          <EpisodePlayMark />
          <EpisodeNumber n={ep.number} />
          {progress.watched && <EpisodeWatched />}
          {settings.showEpisodeRating && <EpisodeRatingMark value={ep.rating} isImdb={!!ep.ratingIsImdb} />}
          <EpisodeProgress ratio={progress.ratio} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h4 className="flex items-center gap-2 text-subtitle font-semibold text-ink">
            <FitText lines={2} data-no-translate className={`${untilArabic(ep.waiting)} ${spoiler?.title ? SPOILER_TEXT_CLASS : ""}`}>
              {ep.title || t("Episode {n}", { n: ep.number })}
            </FitText>
            {ep.filler && <FillerBadge />}
            {isUpcomingDate(ep.airdate) ? <UpcomingBadge /> : null}
          </h4>
          <p className="flex flex-wrap items-center gap-x-2 text-body text-ink-muted">
            <span>
              {[
                t("E{n}", { n: ep.number }),
                ep.absoluteNumber && ep.absoluteNumber !== ep.number ? t("number {n} overall", { n: ep.absoluteNumber }) : null,
                ep.length ? t("{n} min", { n: ep.length }) : null,
                formatAirDate(ep.airdate) || null,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </span>
            {progress.watched && watchedAgo && (
              <span className="text-emerald-300/85">· {t("Watched {ago}", { ago: watchedAgo })}</span>
            )}
            {!progress.watched && progress.ratio > 0.01 && watchedAgo && (
              <span className="text-accent/85">
                · {t("{pct}% watched", { pct: Math.round(progress.ratio * 100) })} · {watchedAgo}
              </span>
            )}
          </p>
          {settings.showEpisodeDescription && ep.synopsis && (
            <p
              dir="auto"
              className={`line-clamp-2 text-label leading-relaxed text-ink-muted [text-align:match-parent] ${untilArabic(ep.waiting)} ${
                spoiler?.desc ? SPOILER_TEXT_CLASS : ""
              }`}
            >
              {ep.synopsis}
            </p>
          )}
        </div>
      </button>
      <div className="-me-2 ms-2 flex shrink-0 items-center gap-1">
        <EpisodeDownloadButton meta={epMeta} episode={playEpisode} />
        <EpisodePageButton meta={epMeta} season={ep.seasonNumber || 1} episode={ep.number} />
      </div>
    </div>
  );
}
