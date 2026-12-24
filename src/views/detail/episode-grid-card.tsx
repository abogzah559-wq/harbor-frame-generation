import { useArabicMeta } from "@/lib/arabic-meta";
import { FitText } from "@/components/fit-text";
import { untilArabic, useArabicEpisode } from "@/lib/arabic-text";
import { CalendarDays, Check, Info, Play, RotateCcw } from "lucide-react";
import { EpisodeDownloadButton } from "./episode-download-button";
import { useEffect, useRef, useState } from "react";
import { EpisodeNumber, EpisodeProgress, EpisodeRatingMark } from "./episode-marks";
import { Poster } from "@/components/poster";
import type { Meta } from "@/lib/cinemeta";
import { prefetchSegments } from "@/lib/skip-intro";
import { formatAirDate } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import { useSettings } from "@/lib/settings";
import { SPOILER_TEXT_CLASS, SPOILER_THUMB_CLASS, type SpoilerMask } from "@/lib/spoilers";
import { FillerBadge, UpcomingBadge } from "./badges";
import type { GridEpisode, Progress } from "./episode-grid-types";

const HOVER_DELAY = 220;

type T = ReturnType<typeof useT>;

export function EpisodeGridCard({
  meta,
  g: given,
  progress,
  spoiler,
  onContextMenu,
}: {
  meta: Meta;
  g: GridEpisode;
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
  const g = useArabicEpisode(given);
  const t = useT();
  const { settings } = useSettings();
  const cardMeta = g.meta ?? meta;
  const [imgIdx, setImgIdx] = useState(0);
  useEffect(() => setImgIdx(0), [g.key]);
  const [preview, setPreview] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const still = g.stills[imgIdx];
  const watched = progress.watched;
  const partial = !watched && progress.ratio > 0.01;
  const minsLeft = partial && g.runtime ? Math.max(1, Math.round(g.runtime * (1 - progress.ratio))) : 0;
  const spoilered = !!spoiler && (spoiler.thumb || spoiler.title || spoiler.desc);

  const enter = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPreview(true), HOVER_DELAY);
    prefetchSegments(cardMeta, { season: g.season, episode: g.number });
  };
  const leave = () => {
    window.clearTimeout(timer.current);
    setPreview(false);
  };
  const ctx = (e: React.MouseEvent) => onContextMenu?.(e, g.season, g.number, watched, g.sourceMetaId);

  const thumbDim = spoiler?.thumb
    ? SPOILER_THUMB_CLASS
    : g.upcoming
      ? "opacity-55 saturate-50"
      : watched
        ? "opacity-45 transition-opacity duration-200 group-hover:opacity-75"
        : "";

  return (
    <div onMouseEnter={enter} onMouseLeave={leave} className={`group relative ${preview ? "z-30" : ""}`}>
      <button
        data-ep={g.number}
        data-no-card-ring
        onClick={g.play}
        onContextMenu={ctx}
        onFocus={() => prefetchSegments(cardMeta, { season: g.season, episode: g.number })}
        className="flex w-full flex-col gap-2.5 text-start"
      >
        <div className="relative aspect-video overflow-hidden rounded-xl">
          <div className={thumbDim}>
            <Poster src={still} seed={g.key} ratio="landscape" onError={() => setImgIdx((i) => i + 1)} />
          </div>
          <EpisodeNumber n={g.number} />
          {g.upcoming && (
            <span className="absolute bottom-2 start-2">
              <UpcomingBadge />
            </span>
          )}
          <StatusTag watched={watched} minsLeft={minsLeft} runtime={g.runtime} t={t} />
          {settings.showEpisodeRating && !g.upcoming && <EpisodeRatingMark value={g.rating} isImdb={!!g.ratingIsImdb} />}
          {partial && <EpisodeProgress ratio={progress.ratio} />}
        </div>
        <div className="flex flex-col gap-0.5 px-0.5">
          <span className="flex items-center gap-1.5">
            <FitText lines={2} data-no-translate className={`text-label font-semibold text-ink ${untilArabic(g.waiting)} ${spoiler?.title ? SPOILER_TEXT_CLASS : ""}`}>
              {g.title || t("Episode {n}", { n: g.number })}
            </FitText>
            {g.filler && <FillerBadge />}
          </span>
          <span className="text-caption text-ink-subtle">
            {t("E{n}", { n: g.number })}
            {g.runtime ? ` · ${t("{n} min", { n: g.runtime })}` : ""}
          </span>
          {settings.showEpisodeDescription && g.overview && (
            <p
              dir="auto"
              className={`mt-0.5 [text-align:match-parent] line-clamp-2 text-body leading-relaxed text-ink-muted ${untilArabic(g.waiting)} ${spoiler?.desc ? SPOILER_TEXT_CLASS : ""}`}
            >
              {g.overview}
            </p>
          )}
        </div>
      </button>
      {preview && !spoilered && (
        <EpisodePreview
          meta={cardMeta}
          g={g}
          still={still}
          watched={watched}
          minsLeft={minsLeft}
          ratio={progress.ratio}
          onContext={ctx}
          t={t}
        />
      )}
    </div>
  );
}

function StatusTag({
  watched,
  minsLeft,
  runtime,
  t,
}: {
  watched: boolean;
  minsLeft: number;
  runtime: number | null;
  t: T;
}) {
  if (watched)
    return (
      <span className="absolute bottom-2 end-2 flex items-center gap-1 rounded-sm bg-black/75 px-1.5 py-0.5 text-caption font-semibold text-emerald-300">
        <Check size={11} strokeWidth={3} />
        {t("Watched")}
      </span>
    );
  if (minsLeft > 0)
    return (
      <span className="absolute bottom-2 end-2 rounded-sm bg-black/75 px-1.5 py-0.5 text-caption font-semibold text-white">
        {t("{n}m left", { n: minsLeft })}
      </span>
    );
  if (runtime)
    return (
      <span className="absolute bottom-2 end-2 rounded-sm bg-black/75 px-1.5 py-0.5 text-caption font-medium text-white">
        {t("{n}m", { n: runtime })}
      </span>
    );
  return null;
}

function EpisodePreview({
  meta,
  g,
  still,
  watched,
  minsLeft,
  ratio,
  onContext,
  t,
}: {
  meta: Meta;
  g: GridEpisode;
  still?: string;
  watched: boolean;
  minsLeft: number;
  ratio: number;
  onContext: (e: React.MouseEvent) => void;
  t: T;
}) {
  const { openEpisodeDetail } = useView();
  const show = useArabicMeta(meta).name;
  return (
    <div className="animate-popover-in absolute -inset-x-2 -top-2 z-30 overflow-hidden rounded-lg border border-edge bg-elevated shadow-[0_24px_60px_-18px_rgba(0,0,0,0.8)]">
      <button onClick={g.play} onContextMenu={onContext} className="block w-full text-start">
        <div className="relative aspect-video overflow-hidden">
          <Poster src={still} seed={g.key} ratio="landscape" />
          {watched && <div className="absolute inset-0 bg-canvas/45" />}
          <EpisodeNumber n={g.number} />
          {minsLeft > 0 && (
            <>
              <span className="absolute bottom-2 end-2 rounded-sm bg-black/75 px-1.5 py-0.5 text-caption font-semibold text-white">
                {t("{n}m left", { n: minsLeft })}
              </span>
              <EpisodeProgress ratio={ratio} />
            </>
          )}
        </div>
      </button>
      <div className="flex flex-col gap-1.5 p-3.5">
        <FitText data-no-translate className="text-micro font-semibold text-ink-subtle">{show}</FitText>
        <FitText as="h4" lines={2} data-no-translate className="text-label font-semibold leading-snug text-ink">
          {g.title || t("Episode {n}", { n: g.number })}
        </FitText>
        <span className="flex items-center gap-1.5 text-caption text-ink-subtle">
          <span className="font-semibold text-ink-muted">{t("E{n}", { n: g.number })}</span>
          {g.airDate && (
            <>
              <span>·</span>
              <CalendarDays size={11} />
              <span>{formatAirDate(g.airDate)}</span>
            </>
          )}
        </span>
        {g.overview && (
          <div className="max-h-28 overflow-y-auto pe-1 text-body leading-relaxed text-ink-muted [scrollbar-width:thin]">
            {g.overview}
          </div>
        )}
        <div className="mt-1 flex gap-2">
          <button
            onClick={g.play}
            className="btn btn-sm btn-primary flex-1"
          >
            {watched ? <RotateCcw size={14} strokeWidth={2.4} /> : <Play size={13} fill="currentColor" />}
            {watched ? t("Watch again") : minsLeft > 0 ? t("Resume") : t("Play")}
          </button>
          <EpisodeDownloadButton
            meta={meta}
            episode={{
              season: g.season,
              episode: g.number,
              runtime: g.runtime ?? undefined,
              name: g.title,
              still: g.stills[0],
              overview: g.overview,
            }}
            size={36}
          />
          <button
            onClick={() => openEpisodeDetail(meta.id, g.season, g.number, meta)}
            aria-label={t("Episode details")}
            title={t("Episode details")}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-edge-soft text-ink-muted transition-colors hover:border-edge hover:text-ink"
          >
            <Info size={15} strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  );
}
