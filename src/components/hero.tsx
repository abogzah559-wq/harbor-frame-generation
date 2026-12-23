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
      className={`group relative cursor-pointer overflow-hidden bg-canvas ${full ? "h-[clamp(620px,88vh,1070px)] rounded-none" : "h-[clamp(660px,74vh,930px)] rounded-[28px]"}`}
      style={{ isolation: "isolate" }}
    >
      {bg && loadBackdrop && (
        <HeroPicture
          owner={meta.id}
          url={bg}
          fallback={meta.poster}
          fullQuality={fullQuality}
          hidden={wantsPlayback && videoReady}
          className={`absolute ${full ? "inset-0 rounded-none object-[50%_22%]" : "inset-[2px] rounded-[26px]"}`}
        />
      )}
      {trailerInfo && (
        <div
          className={`pointer-events-none absolute overflow-hidden transition-opacity duration-500 ${full ? "inset-0 rounded-none" : "inset-[2px] rounded-[26px]"}`}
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
      <div
        className="absolute inset-0 bg-gradient-to-r from-canvas via-canvas/60 via-35% to-transparent to-65% rtl:bg-gradient-to-l"
        style={{ opacity: settings.heroShadow / 100 }}
      />
      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-canvas via-canvas/50 via-40% to-transparent" />
      <MetaAwardsCorner meta={meta} imdbId={resolvedImdb} />

      <div className={`relative flex h-full flex-col justify-center p-14 ${full ? "pt-28 lg:pt-32" : ""}`}>
        <div className="max-w-2xl">
          {rank && (
            <div className="mb-5 inline-flex items-center gap-1.5 self-start rounded-md bg-canvas/85 px-2.5 py-1 text-[12px] font-semibold text-ink">
              <TrendingUp size={12} className="text-accent" />
              <span>
                {t("#{position} in {label} Today", { position: rank.position, label: t(rank.label) })}
              </span>
            </div>
          )}
          <HeroTitlePlate key={meta.id} name={arTitle} logo={logo} resolved={logoResolved} active={active} />
          {(story || storyPending) && (
            <p
              className="mt-6 line-clamp-3 max-w-xl text-[16px] leading-relaxed text-ink-muted"
              // room for the three lines that are coming, so nothing moves when they do
              style={storyPending ? { minHeight: "3lh" } : undefined}
            >
              {story}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-2 text-[14px]">
            {meta.releaseInfo && <Stat label={t("Year")} value={meta.releaseInfo} />}
            {settings.showImdbBadge && imdbRating && (
              <span className="flex items-center gap-2">
                <ImdbIcon className="h-[18px] w-auto rounded-[4px] shadow-[0_1px_3px_rgba(0,0,0,0.35)]" />
                <span className="font-semibold text-ink">{imdbRating}</span>
              </span>
            )}
            {settings.showRtBadge && omdb?.rtCritics != null && (
              <span className="flex items-center gap-2">
                <RtBadge score={omdb.rtCritics} className="h-[18px] w-auto" />
                <span className="font-semibold text-ink">{omdb.rtCritics}%</span>
              </span>
            )}
            {meta.runtime && <Stat label={t("Runtime")} value={runtimeText(meta.runtime)} />}
          </div>
          <div
            className="mt-9 flex gap-3"
            onMouseEnter={() => setOverControls(true)}
            onMouseLeave={() => setOverControls(false)}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                openMeta({ ...meta, logo: logo ?? meta.logo });
              }}
              className="flex h-12 items-center gap-2.5 rounded-full bg-ink px-7 text-[15px] font-semibold text-canvas shadow-[0_8px_24px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.65),inset_0_-1px_0_rgba(0,0,0,0.18)] transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98]"
            >
              <Play size={18} fill="currentColor" />
              {t("Play")}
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
              className="flex h-12 items-center gap-2.5 rounded-full border border-edge bg-canvas/55 px-6 text-[15px] font-medium text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-colors duration-200 hover:border-ink-subtle hover:bg-canvas/75"
            >
              {inWatchlist ? <Check size={18} strokeWidth={2.4} /> : <Plus size={18} strokeWidth={2} />}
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
    <div className="relative flex min-h-[112px] items-end">
      {asText ? (
        <h2 data-no-translate
          className="font-display text-[68px] font-medium leading-[0.98] tracking-tight text-ink"
          style={{ animation: "harbor-fade-in 420ms cubic-bezier(0.32, 0.72, 0.24, 1) both" }}
        >
          {name}
        </h2>
      ) : shown ? (
        <img
          src={shown.src}
          alt={name}
          decoding="async"
          onError={onBroken}
          className="max-h-[120px] w-auto max-w-[460px] object-contain object-left rtl:object-right drop-shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
          style={shown.instant ? undefined : { animation: "harbor-fade-in 360ms cubic-bezier(0.32, 0.72, 0.24, 1) both" }}
        />
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span>
      <span className="text-ink-subtle">{label}: </span>
      <span className="text-ink">{value}</span>
    </span>
  );
}
