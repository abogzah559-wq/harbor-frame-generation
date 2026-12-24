import { Kashida } from "@/components/kashida";
import { memo, useEffect, useRef, useState } from "react";
import { Check, Play, Plus, TrendingUp } from "lucide-react";
import { HeroPicture } from "@/components/hero-picture";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import { MetaAwardsCorner } from "@/components/meta-awards-corner";
import { RtBadge } from "@/components/rt-badge";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { useT, runtimeText } from "@/lib/i18n";
import { usePicture } from "@/lib/image-cache/use-picture";
import { omdbPrefetch, useOmdbScores } from "@/lib/providers/omdb";
import { useImdbRating } from "@/lib/imdb-rating";
import { tmdbImdbId, tmdbLogo, tmdbMovieImages, tmdbTrailerList, useTmdbImdbId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useLocalizedOverview } from "@/lib/use-localized-overview";
import { hasArabic, useArabicMeta } from "@/lib/arabic-meta";
import { effectiveTmdbLanguage } from "@/lib/providers/tmdb/tmdb-client";
import { fetchTrailer, prefetchTrailer, trailerSrc, type TrailerInfo } from "@/lib/trailer";
import { useView } from "@/lib/view";
import { usePageVisible } from "@/lib/visibility";
import { toggleWatchlist, useInWatchlist } from "@/lib/watchlist";

/** A name that is still waiting for its logo is written out after this long. */
const LOGO_WAIT_MS = 700;
/** A story in another language is held back this long for its Arabic version. */
const STORY_WAIT_MS = 5000;

/** False until `ms` after `on` became true. */
function useElapsed(on: boolean, ms: number): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    setElapsed(false);
    if (!on) return;
    const timer = window.setTimeout(() => setElapsed(true), ms);
    return () => window.clearTimeout(timer);
  }, [on, ms]);
  return elapsed;
}

/** The story to show, and whether a better one is still on its way. */
function useStory(meta: Meta): { story: string | undefined; pending: boolean } {
  const localized = useLocalizedOverview(meta);
  const foreign = effectiveTmdbLanguage().toLowerCase().startsWith("ar") && !!localized && !hasArabic(localized);
  const waited = useElapsed(foreign, STORY_WAIT_MS);
  if (hasArabic(meta.description)) return { story: meta.description, pending: false };
  return foreign && !waited ? { story: undefined, pending: true } : { story: localized, pending: false };
}

export const Hero = memo(function Hero({
  meta,
  rank,
  noLogo = false,
  playTrailer = false,
  active = true,
  loadBackdrop = true,
  full = false,
  fullQuality = false,
}: {
  meta: Meta;
  rank?: { label: string; position: number };
  noLogo?: boolean;
  playTrailer?: boolean;
  active?: boolean;
  loadBackdrop?: boolean;
  full?: boolean;
  fullQuality?: boolean;
}) {
  const { settings } = useSettings();
  const { openMeta } = useView();
  const t = useT();
  const { story, pending: storyPending } = useStory(meta);
  const arTitle = useArabicMeta(meta).name;
  const resolvedImdb = useTmdbImdbId(meta.id);
  const inWatchlist = useInWatchlist(meta.id, [resolvedImdb]);
  const [bgUrl, setBgUrl] = useState<string | undefined>(meta.background);
  const [bgResolved, setBgResolved] = useState<boolean>(!!meta.background);
  const bg = bgUrl ?? (bgResolved ? meta.poster : undefined);
  const [trailerCandidates, setTrailerCandidates] = useState<string[]>([]);
  const [trailerInfo, setTrailerInfo] = useState<TrailerInfo | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [overControls, setOverControls] = useState(false);
  const [logo, setLogo] = useState<string | undefined>(meta.logo);
  const [logoResolved, setLogoResolved] = useState<boolean>(!!meta.logo || noLogo);
  const videoRef = useRef<HTMLVideoElement>(null);
  const omdb = useOmdbScores(resolvedImdb ?? undefined);
  const imdbRating = useImdbRating(meta, resolvedImdb);
  const pageVisible = usePageVisible();
  const wantsPlayback = !!playTrailer && !!trailerInfo && !overControls && pageVisible;

  useEffect(() => {
    setTrailerCandidates([]);
    setTrailerInfo(null);
    setVideoReady(false);
    if (!playTrailer) return;
    let cancelled = false;
    const isTmdb = meta.id.startsWith("tmdb:");
    const lookup: Promise<string[]> = isTmdb
      ? tmdbTrailerList(settings.tmdbKey, meta.id)
      : fetchMeta(narrowMediaType(meta.type), meta.id).then((full) => {
          const ids = [
            full?.trailers?.[0]?.source,
            full?.trailerStreams?.[0]?.ytId,
            ...(full?.trailerStreams?.slice(1).map((s) => s.ytId) ?? []),
          ].filter((s): s is string => !!s);
          return Array.from(new Set(ids));
        });
    lookup
      .then((ids) => {
        if (cancelled) return;
        setTrailerCandidates(ids);
        if (ids[0]) prefetchTrailer(ids[0], "360p");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [meta.id, meta.type, settings.tmdbKey, playTrailer]);

  useEffect(() => {
    setLogo(meta.logo);
    setLogoResolved(!!meta.logo || noLogo);
    setBgUrl(meta.background);
    setBgResolved(!!meta.background);
  }, [meta.id, meta.logo, meta.background, noLogo]);

  useEffect(() => {
    if (logoResolved && bgResolved) return;
    let cancelled = false;
    const isTmdb = meta.id.startsWith("tmdb:");
    const resolve: Promise<{ logo?: string; background?: string }> = isTmdb
      ? Promise.all([
          tmdbLogo(settings.tmdbKey, meta.id, meta.originalLanguage),
          tmdbMovieImages(settings.tmdbKey, meta.id).then((urls) => urls[0]),
        ]).then(([logo, background]) => ({ logo, background }))
      : fetchMeta(narrowMediaType(meta.type), meta.id).then((full) => ({
          logo: full?.logo,
          background: full?.background,
        }));
    resolve
      .then(({ logo: l, background: b }) => {
        if (cancelled) return;
        if (!logoResolved) {
          setLogo(l);
          setLogoResolved(true);
        }
        if (!bgResolved) {
          if (b) setBgUrl(b);
          setBgResolved(true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLogoResolved(true);
        setBgResolved(true);
      });
    return () => {
      cancelled = true;
    };
  }, [logoResolved, bgResolved, meta.id, meta.type, settings.tmdbKey]);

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

  useEffect(() => {
    if (!playTrailer || trailerCandidates.length === 0 || trailerInfo) return;
    let cancelled = false;
    fetchTrailer(trailerCandidates[0], "360p").then((info) => {
      if (!cancelled && info) setTrailerInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, [playTrailer, trailerCandidates, trailerInfo]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (wantsPlayback) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [wantsPlayback]);

  useEffect(() => {
    if (!trailerInfo) return;
    const v = videoRef.current;
    return () => {
      if (!v) return;
      try {
        v.pause();
        v.removeAttribute("src");
        v.load();
      } catch {
        void 0;
      }
    };
  }, [trailerInfo]);

  return (
    <section
      onClick={() => openMeta({ ...meta, logo: logo ?? meta.logo })}
      className={`group relative cursor-pointer overflow-hidden bg-canvas ${full ? "h-[clamp(620px,88vh,1070px)] rounded-none" : "h-[clamp(660px,74vh,930px)] rounded-xl"}`}
      style={{ isolation: "isolate" }}
    >
      {bg && loadBackdrop && (
        <HeroPicture
          owner={meta.id}
          url={bg}
          fallback={meta.poster}
          fullQuality={fullQuality}
          hidden={wantsPlayback && videoReady}
          className={`absolute ${full ? "inset-0 rounded-none object-[50%_22%]" : "inset-0"}`}
        />
      )}
      {trailerInfo && (
        <div
          className={`pointer-events-none absolute overflow-hidden transition-opacity duration-500 ${full ? "inset-0 rounded-none" : "inset-0"}`}
          style={{ opacity: wantsPlayback && videoReady ? 1 : 0 }}
        >
          <video
            ref={videoRef}
            src={trailerSrc(trailerInfo)}
            muted
            loop
            playsInline
            preload="none"
            onCanPlay={() => setVideoReady(true)}
            className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 object-cover ${
              // full banner: keep the top and middle of the frame (faces), not the bottom
              full ? "h-full w-full object-[50%_22%]" : "h-[135%] w-[135%]"
            }`}
          />
        </div>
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
                {t("#{position} in {label} Today", { position: rank.position, label: t(rank.label) })}
              </span>
            </div>
          )}
          <HeroTitlePlate key={meta.id} name={arTitle} logo={logo} resolved={logoResolved} active={active} />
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
          <div
            className="mt-7 flex flex-wrap gap-3"
            onMouseEnter={() => setOverControls(true)}
            onMouseLeave={() => setOverControls(false)}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                openMeta({ ...meta, logo: logo ?? meta.logo });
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

/** The title's logo, or its name when there is no logo or it is slow to come.
 *  Once the name is written out it stays while the slide is on screen. */
function HeroTitlePlate({
  name,
  logo,
  resolved,
  active,
}: {
  name: string;
  logo?: string;
  resolved: boolean;
  active: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const { shown, onBroken } = usePicture([logo], { owner: logo ?? "", urgent: true, onFail: () => setFailed(true) });
  const waited = useElapsed(active, LOGO_WAIT_MS);
  const [written, setWritten] = useState(false);
  const none = failed || (resolved && !logo);
  const late = active && waited && !shown;
  useEffect(() => {
    if (!active) setWritten(false);
    else if (late) setWritten(true);
  }, [active, late]);
  const asText = none || late || (active && written);
  return (
    <div className="relative flex min-h-[clamp(58px,6.5vw,135px)] items-end">
      {asText ? (
        <h2 data-no-translate
          className="title-room line-clamp-2 font-display text-[clamp(44px,5vw,104px)] font-bold leading-[1.45] text-ink"
          style={{ animation: "harbor-fade-in 420ms cubic-bezier(0.32, 0.72, 0.24, 1) both" }}
        >
          <Kashida>{name}</Kashida>
        </h2>
      ) : shown ? (
        <img
          src={shown.src}
          alt={name}
          decoding="async"
          onError={onBroken}
          className="max-h-[clamp(110px,10vw,190px)] w-auto max-w-[min(560px,46vw)] object-contain object-left rtl:object-right drop-shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
          style={shown.instant ? undefined : { animation: "harbor-fade-in 360ms cubic-bezier(0.32, 0.72, 0.24, 1) both" }}
        />
      ) : null}
    </div>
  );
}
