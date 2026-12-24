import { untilArabic, useArabicEpisode } from "@/lib/arabic-text";
import { useMemo } from "react";
import { DragStrip } from "@/components/drag-strip";
import { FitText } from "@/components/fit-text";
import { Poster } from "@/components/poster";
import type { Meta } from "@/lib/cinemeta";
import type { KitsuEpisode } from "@/lib/providers/kitsu";
import { useSettings } from "@/lib/settings";
import { SPOILER_TEXT_CLASS, SPOILER_THUMB_CLASS, type SpoilerMask } from "@/lib/spoilers";
import { useView } from "@/lib/view";
import { formatAirDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { EpisodeGrid } from "./episode-grid";
import type { GridEpisode } from "./episode-grid-types";
import { FillerBadge, UpcomingBadge } from "./badges";
import { isUpcomingDate, playEpisodeOf } from "./helpers";
import { EpisodeNumber, EpisodePageButton, EpisodeProgress, EpisodeRatingMark, EpisodeWatched } from "./episode-marks";
import { EpisodeDownloadButton } from "./episode-download-button";

type Progress = { ratio: number; watched: boolean; startedAt: number };

export function AnimeEpisodeStrip({
  meta,
  episodes,
  progressFor,
  spoilerFor,
  onContextMenu,
  layout = "strip",
  onReachEnd,
  metaForEp,
}: {
  meta: Meta;
  episodes: KitsuEpisode[];
  progressFor: (ep: KitsuEpisode) => Progress;
  spoilerFor?: (ep: KitsuEpisode) => SpoilerMask;
  onContextMenu?: (
    e: React.MouseEvent,
    season: number,
    episode: number,
    watched: boolean,
    sourceMetaId?: string,
  ) => void;
  layout?: "strip" | "grid";
  onReachEnd?: () => void;
  metaForEp?: (ep: KitsuEpisode) => Meta;
}) {
  const { openPicker } = useView();
  const { settings } = useSettings();
  const t = useT();

  const gridEpisodes = useMemo<GridEpisode[]>(
    () =>
      episodes.map((ep) => {
        const epMeta = metaForEp ? metaForEp(ep) : meta;
        return {
          key: String(ep.id),
          number: ep.number,
          season: ep.seasonNumber || 1,
          title: ep.title || t("Episode {n}", { n: ep.number }),
          stills: [ep.thumbnail, ep.thumbnailFallback, meta.background].filter((u): u is string => !!u),
          runtime: ep.length,
          airDate: ep.airdate,
          overview: ep.synopsis || undefined,
          rating: ep.rating ?? undefined,
          ratingIsImdb: ep.rating != null ? !!ep.ratingIsImdb : false,
          filler: ep.filler,
          upcoming: isUpcomingDate(ep.airdate),
          meta: epMeta,
          sourceMetaId: ep.sourceMetaId,
          play: () =>
            openPicker(epMeta, playEpisodeOf(ep), { autoPlay: settings.instantPlay }),
        };
      }),
    [episodes, meta, metaForEp, openPicker, settings.instantPlay, t],
  );
  const epByKey = useMemo(() => {
    const m = new Map<string, KitsuEpisode>();
    for (const e of episodes) m.set(String(e.id), e);
    return m;
  }, [episodes]);

  if (layout === "grid") {
    return (
      <EpisodeGrid
        meta={meta}
        episodes={gridEpisodes}
        progressFor={(g) => progressFor(epByKey.get(g.key)!)}
        spoilerFor={spoilerFor ? (g) => spoilerFor(epByKey.get(g.key)!) : undefined}
        onContextMenu={onContextMenu}
      />
    );
  }
  return (
    <DragStrip itemCount={episodes.length} onReachEnd={onReachEnd}>
      {episodes.map((ep) => (
        <div key={ep.id} className="w-[244px] shrink-0">
          <AnimeEpisodeStripCard
            meta={metaForEp ? metaForEp(ep) : meta}
            ep={ep}
            progress={progressFor(ep)}
            spoiler={spoilerFor?.(ep)}
            onContextMenu={onContextMenu}
          />
        </div>
      ))}
    </DragStrip>
  );
}

function AnimeEpisodeStripCard({
  meta,
  ep: given,
  progress,
  spoiler,
  onContextMenu,
}: {
  meta: Meta;
  ep: KitsuEpisode;
  progress: Progress;
  spoiler?: SpoilerMask;
  onContextMenu?: (
    e: React.MouseEvent,
    season: number,
    episode: number,
    watched: boolean,
    sourceMetaId?: string,
  ) => void;
}) {
  const ep = useArabicEpisode(given);
  const t = useT();
  const { openPicker } = useView();
  const { settings } = useSettings();
  const upcoming = isUpcomingDate(ep.airdate);

  const handlePlayClick = () => {
    openPicker(meta, playEpisodeOf(ep), { autoPlay: settings.instantPlay });
  };

  return (
    <div
      data-ep={ep.number}
      data-no-card-ring
      onContextMenu={(e) =>
        onContextMenu?.(e, ep.seasonNumber || 1, ep.number, progress.watched, ep.sourceMetaId)
      }
      className="group flex w-full flex-col gap-2.5 text-start"
    >
      <button
        type="button"
        onClick={handlePlayClick}
        className="relative aspect-video overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
      >
        <div className={`${spoiler?.thumb ? SPOILER_THUMB_CLASS : ""} ${upcoming ? "opacity-55 saturate-50" : ""}`}>
          <Poster src={ep.thumbnail ?? undefined} seed={String(ep.id)} ratio="landscape" className="" fallbacks={[ep.thumbnailFallback, meta.background]} />
        </div>
        {upcoming && (
          <span className="absolute bottom-2 start-2 transition-opacity group-hover:opacity-0">
            <UpcomingBadge />
          </span>
        )}

        {settings.showEpisodeRating && <EpisodeRatingMark value={ep.rating} isImdb={!!ep.ratingIsImdb} comes />}
        {settings.showEpisodeDescription && ep.synopsis && (
          <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end bg-gradient-to-t from-black/92 via-black/55 to-transparent p-2 pt-10 text-start pointer-events-none opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            <p dir="auto" className={`[text-align:match-parent] line-clamp-5 text-micro leading-[1.35] text-white/95 drop-shadow-md ${untilArabic(ep.waiting)}`}>
              {ep.synopsis}
            </p>
          </div>
        )}

        <EpisodeNumber n={ep.number} leaves />
        {progress.watched && <EpisodeWatched leaves />}
        <EpisodeProgress ratio={progress.ratio} leaves />
      </button>
      <div className="flex items-start justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={handlePlayClick}
          className="flex min-w-0 flex-1 flex-col gap-0.5 text-start focus-visible:outline-none"
        >
          <span className="flex items-center gap-2">
            <FitText lines={2} data-no-translate className={`text-label font-semibold text-ink ${untilArabic(ep.waiting)} ${spoiler?.title ? SPOILER_TEXT_CLASS : ""}`}>
              {ep.title || t("Episode {n}", { n: ep.number })}
            </FitText>
            {ep.filler && <FillerBadge />}
          </span>
          <span className="text-caption text-ink-subtle">
            {t("E{n}", { n: ep.number })}
            {ep.length ? ` · ${t("{n} min", { n: ep.length })}` : ""}
            {upcoming && ep.airdate ? ` · ${formatAirDate(ep.airdate)}` : ""}
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <EpisodeDownloadButton meta={meta} episode={playEpisodeOf(ep)} size={30} />
          <EpisodePageButton meta={meta} season={ep.seasonNumber || 1} episode={ep.number} small />
        </div>
      </div>
    </div>
  );
}
