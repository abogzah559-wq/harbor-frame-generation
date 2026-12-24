import { Kashida } from "@/components/kashida";
import { memo, useEffect, useState } from "react";
import { Check, Play, Plus, TrendingUp } from "lucide-react";
import { HeroPicture } from "@/components/hero-picture";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import { MetaAwardsCorner } from "@/components/meta-awards-corner";
import { RtBadge } from "@/components/rt-badge";
import { TitlePlate } from "@/components/title-plate";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { useT, runtimeText } from "@/lib/i18n";
import { omdbPrefetch, useOmdbScores } from "@/lib/providers/omdb";
import { useImdbRating } from "@/lib/imdb-rating";
import { tmdbImdbId, tmdbMovieImages, useTmdbImdbId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useStory } from "@/lib/use-localized-overview";
import { useView } from "@/lib/view";
import type { Slide } from "@/views/home/hero-slides";
import { toggleWatchlist, useInWatchlist } from "@/lib/watchlist";

export const Hero = memo(function Hero({
  meta,
  rank,
  active = true,
  full = false,
  fullQuality = false,
  onReady,
}: {
  meta: Meta;
  rank?: Slide["rank"];
  active?: boolean;
  full?: boolean;
  fullQuality?: boolean;
  /** its picture can be drawn */
  onReady?: (id: string) => void;
}) {
  const { settings } = useSettings();
  const { openMeta } = useView();
  const t = useT();
  const { story, pending: storyPending } = useStory(meta);
  const resolvedImdb = useTmdbImdbId(meta.id);
  const inWatchlist = useInWatchlist(meta.id, [resolvedImdb]);
  const [bgUrl, setBgUrl] = useState<string | undefined>(meta.background);
  const [bgResolved, setBgResolved] = useState<boolean>(!!meta.background);
  const bg = bgUrl ?? (bgResolved ? meta.poster : undefined);
  const omdb = useOmdbScores(resolvedImdb ?? undefined);
  const imdbRating = useImdbRating(meta, resolvedImdb);
  useEffect(() => {
    setBgUrl(meta.background);
    setBgResolved(!!meta.background);
  }, [meta.id, meta.background]);

  useEffect(() => {
    if (bgResolved) return;
    let cancelled = false;
    const resolve: Promise<string | undefined> = meta.id.startsWith("tmdb:")
      ? tmdbMovieImages(settings.tmdbKey, meta.id).then((urls) => urls[0])
      : fetchMeta(narrowMediaType(meta.type), meta.id).then((full) => full?.background);
    resolve
      .catch(() => undefined)
      .then((url) => {
        if (cancelled) return;
        if (url) setBgUrl(url);
        setBgResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bgResolved, meta.id, meta.type, settings.tmdbKey]);

  useEffect(() => {
    if (!active || !settings.omdbKey) return;
    let cancelled = false;
    tmdbImdbId(settings.tmdbKey, meta.id).then((id) => {
      if (cancelled || !id) return;
      omdbPrefetch(settings.omdbKey, id);
    });
    return () => {
      cancelled = true;
    };
  }, [active, meta.id, settings.tmdbKey, settings.omdbKey]);

  return (
    <section
      onClick={() => openMeta(meta)}
      className={`group relative h-full cursor-pointer overflow-hidden bg-canvas ${full ? "" : "rounded-xl"}`}
      style={{ isolation: "isolate" }}
    >
      {bg && (
        <HeroPicture
          owner={meta.id}
          url={bg}
          fallback={meta.poster}
          fullQuality={fullQuality}
          onReady={() => onReady?.(meta.id)}
          className={`absolute ${full ? "inset-0 rounded-none object-[50%_22%]" : "inset-0"}`}
        />
      )}
      {/* Text side and bottom fade to the page; the rest of the picture stays as it is. */}
      <div className="harbor-scrim-side absolute inset-0" style={{ opacity: settings.heroShadow / 100 }} />
      <div className="harbor-scrim-bottom absolute inset-x-0 bottom-0 h-[62%]" />
      <MetaAwardsCorner meta={meta} imdbId={resolvedImdb} at={full ? "end-gutter bottom-[clamp(104px,13vh,150px)]" : undefined} />

      <div className={`relative flex h-full flex-col justify-end ${full ? "px-gutter pb-[clamp(104px,13vh,150px)] pt-28" : "p-14"}`}>
        <div className="flex max-w-[min(760px,56vw)] flex-col items-start max-lg:max-w-[640px]">
          {rank && (
            <div className="inline-flex items-center gap-2 text-field font-medium text-accent">
              <TrendingUp size={18} strokeWidth={2.2} />
              <span>
                {rank.position
                  ? t("#{position} in {label} This Week", { position: rank.position, label: t(rank.label) })
                  : t(rank.label)}
              </span>
            </div>
          )}
          <TitlePlate key={meta.id} meta={meta} active={active} />
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-field font-medium text-ink">
            {settings.showImdbBadge && imdbRating && (
              <span className="flex items-center gap-2">
                <ImdbIcon className="h-[20px] w-auto rounded-[4px]" />
                <span className="font-bold">{imdbRating}</span>
              </span>
            )}
            {settings.showRtBadge && omdb?.rtCritics != null && (
              <span className="flex items-center gap-2">
                <RtBadge score={omdb.rtCritics} className="h-[20px] w-auto" />
                <span className="font-bold">{omdb.rtCritics}%</span>
              </span>
            )}
            {meta.releaseInfo && <span aria-label={`${t("Year")} ${meta.releaseInfo}`}>{meta.releaseInfo}</span>}
            {meta.runtime && <span aria-label={`${t("Runtime")} ${runtimeText(meta.runtime)}`}>{runtimeText(meta.runtime)}</span>}
            {meta.genres?.slice(0, 3).map((g) => (
              <span key={g} className="text-ink-muted">{t(g)}</span>
            ))}
          </div>
          {(story || storyPending) && (
            <p
              className="mt-4 line-clamp-3 max-w-[620px] text-subtitle leading-[1.75] text-ink-muted"
              // room for the three lines that are coming, so nothing moves when they do
              style={storyPending ? { minHeight: "3lh" } : undefined}
            >
              {story}
            </p>
          )}
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              onClick={(e) => {
                e.stopPropagation();
                openMeta(meta);
              }}
              className="btn btn-lg btn-primary"
            >
              <Play size={20} fill="currentColor" />
              <Kashida max={1}>{t("Play")}</Kashida>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleWatchlist({
                  id: meta.id,
                  type: meta.type,
                  name: meta.name,
                  poster: meta.poster,
                  imdbId: resolvedImdb,
                });
              }}
              className="btn btn-lg btn-glass"
            >
              {inWatchlist ? <Check size={20} strokeWidth={2.4} /> : <Plus size={20} strokeWidth={2.2} />}
              {inWatchlist ? t("In Watchlist") : t("Add to Watchlist")}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});
