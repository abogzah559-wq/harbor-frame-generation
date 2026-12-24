import { FitText } from "@/components/fit-text";
import { useArabicEpisode } from "@/lib/arabic-text";
import { Check, Eye, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EpisodeRatingBadge } from "./episode-rating-badge";
import { Poster } from "@/components/poster";
import type { Meta } from "@/lib/cinemeta";
import { formatAirDate } from "@/lib/dates";
import type { Episode } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { SPOILER_TEXT_CLASS, SPOILER_THUMB_CLASS, type SpoilerMask } from "@/lib/spoilers";
import { useView } from "@/lib/view";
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
  const { openEpisodeDetail } = useView();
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
          <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-canvas">
              <Play size={18} fill="currentColor" />
            </div>
          </div>
          <span className="absolute start-2 top-2 min-w-7 rounded-sm bg-black/75 px-1.5 py-0.5 text-center text-caption font-semibold text-white">
            {ep.episodeNumber}
          </span>
          {progress.watched && (
            <span className="absolute end-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-950/80 text-emerald-200 ring-1 ring-emerald-400/40">
              <Check size={12} strokeWidth={3} />
            </span>
          )}
          {settings.showEpisodeRating && ratingValue != null && ratingValue > 0 && (
            <div className="pointer-events-none absolute bottom-2 start-2 z-[5] flex items-center gap-1.5 rounded-md bg-black/70 px-1.5 py-0.5 drop-shadow-md">
              <EpisodeRatingBadge value={ratingValue} isImdb={ratingIsImdb} />
            </div>
          )}
          {progress.ratio > 0.01 && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/55">
              <div
                className="h-full bg-accent"
                style={{ width: `${Math.max(2, progress.ratio * 100)}%` }}
              />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h4 className="flex items-center gap-2 text-subtitle font-semibold text-ink">
            <FitText lines={2} data-no-translate className={spoiler?.title ? SPOILER_TEXT_CLASS : ""}>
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
              className={`line-clamp-2 text-label leading-relaxed text-ink-muted ${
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
        <button
          type="button"
          onClick={() => openEpisodeDetail(meta.id, ep.seasonNumber, ep.episodeNumber, meta)}
          aria-label={t("Episode details")}
          title={t("Episode details")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-raised hover:text-ink"
        >
          <Eye size={18} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
