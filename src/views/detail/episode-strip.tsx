import { untilArabic, useArabicEpisode } from "@/lib/arabic-text";
import { EpisodeNumber, EpisodePageButton, EpisodeProgress, EpisodeRatingMark, EpisodeWatched } from "./episode-marks";
import { useEffect, useMemo, useState } from "react";
import { DragStrip } from "@/components/drag-strip";
import { FitText } from "@/components/fit-text";
import { Poster } from "@/components/poster";
import type { Meta } from "@/lib/cinemeta";
import type { Episode } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { SPOILER_TEXT_CLASS, SPOILER_THUMB_CLASS, type SpoilerMask } from "@/lib/spoilers";
import { useLocalAwareSeriesPlay } from "@/lib/local-library/use-series-play";
import { useT } from "@/lib/i18n";
import { episodeLabel } from "@/lib/i18n/format";
import { EpisodeGrid } from "./episode-grid";
import type { GridEpisode } from "./episode-grid-types";
import { EpisodeDownloadButton } from "./episode-download-button";
import { isUpcomingDate } from "./helpers";

type Progress = { ratio: number; watched: boolean; startedAt: number };

export function EpisodeStrip({
  meta,
  episodes,
  progressFor,
  thumbnailFor,
  spoilerFor,
  onContextMenu,
  layout = "strip",
  seriesImdbId,
  cinemetaVideos,
}: {
  meta: Meta;
  episodes: Episode[];
  progressFor: (ep: Episode) => Progress;
  thumbnailFor: (ep: Episode) => string | undefined;
  spoilerFor?: (ep: Episode) => SpoilerMask;
  onContextMenu?: (e: React.MouseEvent, season: number, episode: number, watched: boolean) => void;
  layout?: "strip" | "grid";
  seriesImdbId?: string | null;
  cinemetaVideos?: Meta["videos"];
}) {
  const { settings } = useSettings();
  const playLocalAware = useLocalAwareSeriesPlay();
  const t = useT();

  const gridEpisodes = useMemo<GridEpisode[]>(
    () =>
      episodes.map((ep) => {
        const tmdbStill = ep.stillPath
          ? `https://image.tmdb.org/t/p/${settings.hdEpisodeImages ? "original" : "w300"}${ep.stillPath}`
          : ep.stillUrl;
        const stills = [tmdbStill, thumbnailFor(ep)].filter((u): u is string => !!u);
        return {
          key: String(ep.id),
          number: ep.episodeNumber,
          season: ep.seasonNumber,
          title: ep.name || t("Episode {n}", { n: ep.episodeNumber }),
          stills,
          runtime: ep.runtime,
          airDate: ep.airDate,
          overview: ep.overview || undefined,
          rating: ep.imdbRating ?? ep.voteAverage ?? undefined,
          ratingIsImdb: ep.imdbRating != null,
          upcoming: isUpcomingDate(ep.airDate),
          play: () =>
            playLocalAware({
              meta,
              episode: {
                season: ep.seasonNumber,
                episode: ep.episodeNumber,
                runtime: ep.runtime ?? undefined,
                name: ep.name || undefined,
                still: stills[0],
                overview: ep.overview || undefined,
              },
              opts: { autoPlay: settings.instantPlay || settings.seasonSourceLock },
              imdbId: seriesImdbId,
              videos: cinemetaVideos,
            }),
        };
      }),
    [episodes, thumbnailFor, meta, playLocalAware, settings.instantPlay, settings.seasonSourceLock, settings.hdEpisodeImages, t, seriesImdbId, cinemetaVideos],
  );
  const epByNumber = useMemo(() => {
    const m = new Map<number, Episode>();
    for (const e of episodes) m.set(e.episodeNumber, e);
    return m;
  }, [episodes]);

  if (layout === "grid") {
    return (
      <EpisodeGrid
        meta={meta}
        episodes={gridEpisodes}
        progressFor={(g) => progressFor(epByNumber.get(g.number)!)}
        spoilerFor={spoilerFor ? (g) => spoilerFor(epByNumber.get(g.number)!) : undefined}
        onContextMenu={onContextMenu}
      />
    );
  }
  return (
    <DragStrip itemCount={episodes.length}>
      {episodes.map((ep) => (
        <div key={ep.id} className="w-[244px] shrink-0">
          <EpisodeStripCard
            meta={meta}
            ep={ep}
            progress={progressFor(ep)}
            thumbnail={thumbnailFor(ep)}
            spoiler={spoilerFor?.(ep)}
            onContextMenu={onContextMenu}
            seriesImdbId={seriesImdbId}
            cinemetaVideos={cinemetaVideos}
          />
        </div>
      ))}
    </DragStrip>
  );
}

function EpisodeStripCard({
  meta,
  ep: given,
  progress,
  thumbnail,
  spoiler,
  onContextMenu,
  seriesImdbId,
  cinemetaVideos,
}: {
  meta: Meta;
  ep: Episode;
  progress: Progress;
  thumbnail?: string;
  spoiler?: SpoilerMask;
  onContextMenu?: (e: React.MouseEvent, season: number, episode: number, watched: boolean) => void;
  seriesImdbId?: string | null;
  cinemetaVideos?: Meta["videos"];
}) {
  const ep = useArabicEpisode(given);
  const t = useT();
  const playLocalAware = useLocalAwareSeriesPlay();
  const { settings } = useSettings();
  const ratingValue = ep.imdbRating ?? ep.voteAverage;
  const ratingIsImdb = ep.imdbRating != null;

  const [imgIdx, setImgIdx] = useState(0);
  useEffect(() => {
    setImgIdx(0);
  }, [ep.id]);

  const still = useMemo(() => {
    const tmdbSize = settings.hdEpisodeImages ? "original" : "w300";
    if (imgIdx === 0 && ep.stillPath) return `https://image.tmdb.org/t/p/${tmdbSize}${ep.stillPath}`;
    if (imgIdx === 0 && !ep.stillPath && ep.stillUrl) return ep.stillUrl;
    if (imgIdx <= 1 && thumbnail) return thumbnail;
    return undefined;
  }, [ep.stillPath, ep.stillUrl, imgIdx, thumbnail, settings.hdEpisodeImages]);

  const handlePlayClick = () => {
    playLocalAware({
      meta,
      episode: {
        season: ep.seasonNumber,
        episode: ep.episodeNumber,
        runtime: ep.runtime ?? undefined,
        name: ep.name || undefined,
        still,
        overview: ep.overview || undefined,
      },
      opts: { autoPlay: settings.instantPlay || settings.seasonSourceLock },
      imdbId: seriesImdbId,
      videos: cinemetaVideos,
    });
  };

  return (
    <div
      data-ep={ep.episodeNumber}
      data-no-card-ring
      onContextMenu={(e) => onContextMenu?.(e, ep.seasonNumber, ep.episodeNumber, progress.watched)}
      className="group flex w-full flex-col gap-2.5 text-start"
    >
      <button
        type="button"
        onClick={handlePlayClick}
        className="relative aspect-video overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <div className={spoiler?.thumb ? SPOILER_THUMB_CLASS : undefined}>
          <Poster
            src={still}
            seed={String(ep.id)}
            ratio="landscape"
            className=""
            onError={() => setImgIdx((i) => i + 1)}
          />
        </div>
        
        {settings.showEpisodeRating && <EpisodeRatingMark value={ratingValue} isImdb={ratingIsImdb} comes />}
        {settings.showEpisodeDescription && ep.overview && (
          <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end bg-gradient-to-t from-black/92 via-black/55 to-transparent p-2 pt-10 text-start pointer-events-none opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <p dir="auto" className={`[text-align:match-parent] line-clamp-5 text-micro leading-[1.35] text-white/95 drop-shadow-md ${untilArabic(ep.waiting)}`}>
              {ep.overview}
            </p>
          </div>
        )}

        <EpisodeNumber n={ep.episodeNumber} leaves />
        {progress.watched && <EpisodeWatched leaves />}
        <EpisodeProgress ratio={progress.ratio} leaves />
      </button>
      <div className="flex items-start justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={handlePlayClick}
          className="flex min-w-0 flex-1 flex-col gap-0.5 text-start focus-visible:outline-none"
        >
          <FitText lines={2} data-no-translate className={`text-label font-semibold text-ink ${untilArabic(ep.waiting)} ${spoiler?.title ? SPOILER_TEXT_CLASS : ""}`}>
            {ep.name || t("Episode {n}", { n: ep.episodeNumber })}
          </FitText>
          <span className="text-caption text-ink-subtle">
            {episodeLabel(ep.seasonNumber, ep.episodeNumber)}
            {ep.runtime ? ` · ${t("{n} min", { n: ep.runtime })}` : ""}
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <EpisodeDownloadButton
            meta={meta}
            episode={{
              season: ep.seasonNumber,
              episode: ep.episodeNumber,
              runtime: ep.runtime ?? undefined,
              name: ep.name || undefined,
              still,
              overview: ep.overview || undefined,
            }}
            size={30}
          />
          <EpisodePageButton meta={meta} season={ep.seasonNumber} episode={ep.episodeNumber} small />
        </div>
      </div>
    </div>
  );
}
