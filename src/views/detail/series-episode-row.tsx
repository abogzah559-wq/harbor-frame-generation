import { FitText } from "@/components/fit-text";
import { untilArabic, useArabicEpisode } from "@/lib/arabic-text";
import { useEffect, useMemo, useState } from "react";
import { EpisodeNumber, EpisodePageButton, EpisodePlayMark, EpisodeProgress, EpisodeRatingMark, EpisodeWatched } from "./episode-marks";
import { Poster } from "@/components/poster";
import type { Meta } from "@/lib/cinemeta";
import { formatAirDate } from "@/lib/dates";
import type { Episode } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { SPOILER_TEXT_CLASS, SPOILER_THUMB_CLASS, type SpoilerMask } from "@/lib/spoilers";
import { useLocalAwareSeriesPlay } from "@/lib/local-library/use-series-play";
import { useT, timeAgo } from "@/lib/i18n";
import { prefetchSegments } from "@/lib/skip-intro";
import { NewBadge, UpcomingBadge } from "./badges";
import { EpisodeDownloadButton } from "./episode-download-button";
import { isNewEpisode, isUpcomingEpisode } from "./helpers";
import { episodeLabel } from "@/lib/i18n/format";

export function EpisodeRow({
  meta,
  ep: given,
  progress,
  cinemetaThumbnail,
  cinemetaVideos,
  seriesImdbId,
  spoiler,
  onContextMenu,
}: {
  meta: Meta;
  ep: Episode;
  progress: { ratio: number; watched: boolean; startedAt: number };
  cinemetaThumbnail?: string;
  cinemetaVideos?: Meta["videos"];
  seriesImdbId?: string | null;
  spoiler?: SpoilerMask;
  onContextMenu?: (e: React.MouseEvent, season: number, episode: number, watched: boolean) => void;
}) {
  const ep = useArabicEpisode(given);
  const t = useT();
  const playEpisodeLocalAware = useLocalAwareSeriesPlay();
  const { settings } = useSettings();
  const ratingValue = ep.imdbRating ?? ep.voteAverage;
  const ratingIsImdb = ep.imdbRating != null;
  const tmdbStill = ep.stillPath
    ? `https://image.tmdb.org/t/p/${settings.hdEpisodeImages ? "original" : "w300"}${ep.stillPath}`
    : ep.stillUrl;
  const candidates = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const u of [tmdbStill, cinemetaThumbnail]) {
      if (!u || seen.has(u)) continue;
      seen.add(u);
      out.push(u);
    }
    return out;
  }, [tmdbStill, cinemetaThumbnail]);
  const [imgIdx, setImgIdx] = useState(0);
  useEffect(() => {
    setImgIdx(0);
  }, [ep.id]);
  const still = candidates[imgIdx];
  const watchedAgo = progress.startedAt > 0 ? timeAgo(progress.startedAt) : "";
  const resolvedImdbId = useMemo(() => {
    const v = cinemetaVideos?.find((x) => x.season === ep.seasonNumber && x.episode === ep.episodeNumber);
    return v?.id ?? undefined;
  }, [cinemetaVideos, ep.seasonNumber, ep.episodeNumber]);
  const playEpisode = {
    season: ep.seasonNumber,
    episode: ep.episodeNumber,
    runtime: ep.runtime ?? undefined,
    name: ep.name || undefined,
    still,
    overview: ep.overview || undefined,
    imdbId: resolvedImdbId,
  };

  return (
    <div
      data-ep={ep.episodeNumber}
      data-no-card-ring
      onContextMenu={(e) => onContextMenu?.(e, ep.seasonNumber, ep.episodeNumber, progress.watched)}
      onMouseEnter={() => prefetchSegments(meta, playEpisode)}
      className="group -mx-4 flex items-center gap-2 rounded-lg px-4 py-4 transition-colors hover:bg-elevated"
    >
      <button
        onClick={() =>
          playEpisodeLocalAware({
            meta,
            episode: playEpisode,
            opts: { autoPlay: settings.instantPlay || settings.seasonSourceLock },
            imdbId: seriesImdbId,
            videos: cinemetaVideos,
          })
        }
        onFocus={() => prefetchSegments(meta, playEpisode)}
        className="flex min-w-0 flex-1 items-center gap-6 text-start"
      >
        <div className="relative w-[clamp(200px,13vw,280px)] shrink-0 overflow-hidden rounded-lg">
          <div className={spoiler?.thumb ? SPOILER_THUMB_CLASS : undefined}>
            <Poster
              src={still}
              seed={String(ep.id)}
              ratio="landscape"
              onError={() => setImgIdx((i) => i + 1)}
            />
          </div>
          <EpisodePlayMark />
          <EpisodeNumber n={ep.episodeNumber} />
          {progress.watched && <EpisodeWatched />}
          {settings.showEpisodeRating && <EpisodeRatingMark value={ratingValue} isImdb={ratingIsImdb} />}
          <EpisodeProgress ratio={progress.ratio} />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h4 className="flex items-center gap-2 text-subtitle font-semibold text-ink">
            <FitText lines={2} data-no-translate className={`${untilArabic(ep.waiting)} ${spoiler?.title ? SPOILER_TEXT_CLASS : ""}`}>
              {ep.name || t("Episode {n}", { n: ep.episodeNumber })}
            </FitText>
            {isUpcomingEpisode(ep) ? <UpcomingBadge /> : isNewEpisode(ep) && <NewBadge />}
          </h4>
          <p className="flex flex-wrap items-center gap-x-2 text-body text-ink-muted">
            <span>
              {[
                ep.name ? episodeLabel(ep.seasonNumber, ep.episodeNumber) : null,
                ep.runtime ? t("{n} min", { n: ep.runtime }) : null,
                formatAirDate(ep.airDate) || null,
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
          {settings.showEpisodeDescription && ep.overview && (
            <p
              dir="auto"
              className={`[text-align:match-parent] line-clamp-2 text-label leading-relaxed text-ink-muted ${untilArabic(ep.waiting)} ${
                spoiler?.desc ? SPOILER_TEXT_CLASS : ""
              }`}
            >
              {ep.overview}
            </p>
          )}
        </div>
      </button>
      <div className="-me-2 ms-2 flex shrink-0 items-center gap-1">
        <EpisodeDownloadButton meta={meta} episode={playEpisode} />
        <EpisodePageButton meta={meta} season={ep.seasonNumber} episode={ep.episodeNumber} />
      </div>
    </div>
  );
}
