import { Kashida } from "@/components/kashida";
import { ChevronRight, Info, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HeroPager } from "@/components/hero-pager";
import { HeroPicture } from "@/components/hero-picture";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import { MetaAwardsCorner } from "@/components/meta-awards-corner";
import { TitlePlate } from "@/components/title-plate";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { tmdbTrailerList, useTmdbImdbId } from "@/lib/providers/tmdb";
import { useImdbRating } from "@/lib/imdb-rating";
import { useSettings } from "@/lib/settings";
import { useBanner } from "@/lib/use-banner";
import { useStory } from "@/lib/use-localized-overview";
import { smartPlayEpisode } from "@/lib/smart-play";
import { fetchTrailer, prefetchTrailer, trailerSrc, type TrailerInfo } from "@/lib/trailer";
import { useT, runtimeText, t as uiText } from "@/lib/i18n";
import { useView } from "@/lib/view";
import { observe, usePageVisible } from "@/lib/visibility";

const ROTATE_MS = 11000;
/** Leaves the first row of the page in sight, also in a low window. */
const HEIGHT = "h-[clamp(520px,calc(100vh-200px),980px)]";
export function CinemaHero({
  slides,
  eyebrow = "Featured film",
  tools,
}: {
  slides: Meta[];
  eyebrow?: string;
  /** what the page shows at the end of the banner's last line */
  tools?: ReactNode;
}) {
  const [at, setActive] = useState(0);
  const active = at < slides.length ? at : 0;
  const [paused, setPaused] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const pageVisible = usePageVisible();
  const ref = useRef<HTMLElement>(null);
  const banner = useBanner({ ids: slides.map((m) => m.id), active, onActive: setActive });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observe(el, setInViewport);
  }, []);

  const { advance, dragging } = banner;
  const next = useRef(advance);
  next.current = advance;
  useEffect(() => {
    if (paused || dragging || !inViewport || !pageVisible || slides.length < 2) return;
    const timer = setInterval(() => next.current(), ROTATE_MS);
    return () => clearInterval(timer);
  }, [active, paused, dragging, inViewport, pageVisible, slides.length]);

  return (
    <section
      ref={ref}
      className={`harbor-bleed-stremio relative overflow-hidden bg-canvas ${HEIGHT}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {slides.length === 0 ? (
        <div className="absolute inset-0 bg-elevated/30" />
      ) : (
        <div
          {...banner.dragHandlers}
          className={`relative h-full w-full touch-pan-y select-none overflow-hidden ${
            slides.length < 2 ? "" : dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          {slides.map((m, i) => {
            const place = banner.placeOf(i);
            if (place === undefined) return null;
            return (
              <div key={m.id} data-slide={place} inert={place !== 0} className="absolute inset-0" style={banner.slideStyle(i)}>
                <CinemaSlide meta={m} active={place === 0 && !dragging} eyebrow={eyebrow} onReady={banner.onReady} />
              </div>
            );
          })}
        </div>
      )}
      <HeroPager
        count={slides.length}
        active={banner.pointed}
        onJump={banner.jump}
        end={tools}
        className="absolute inset-x-gutter bottom-8 z-10"
      />
    </section>
  );
}

function CinemaSlide({
  meta,
  active,
  eyebrow,
  onReady,
}: {
  meta: Meta;
  active: boolean;
  eyebrow: string;
  onReady: (id: string) => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { openMeta, openPicker } = useView();
  const { story } = useStory(meta);
  const resolvedImdb = useTmdbImdbId(meta.id);
  const imdbRating = useImdbRating(meta, resolvedImdb);
  const [trailerCandidates, setTrailerCandidates] = useState<string[]>([]);
  const [trailerInfo, setTrailerInfo] = useState<TrailerInfo | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pageVisible = usePageVisible();
  const wantsPlayback = active && !!trailerInfo && pageVisible;
  const bg = meta.background || meta.poster;

  useEffect(() => {
    if (!active) return;
    setTrailerCandidates([]);
    setTrailerInfo(null);
    setVideoReady(false);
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
  }, [active, meta.id, meta.type, settings.tmdbKey]);

  useEffect(() => {
    if (!active || trailerCandidates.length === 0 || trailerInfo) return;
    let cancelled = false;
    fetchTrailer(trailerCandidates[0], "360p").then((info) => {
      if (!cancelled && info) setTrailerInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, [active, trailerCandidates, trailerInfo]);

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
    <div
      aria-hidden={!active}
      className="relative h-full w-full"
    >
      {bg && (
        <HeroPicture
          owner={meta.id}
          url={bg}
          fallback={meta.poster}
          fullQuality={settings.heroFullQuality}
          hidden={wantsPlayback && videoReady}
          onReady={() => onReady(meta.id)}
          className="absolute inset-0"
        />
      )}
      {trailerInfo && (
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700"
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
            className="absolute left-1/2 top-1/2 h-[135%] w-[135%] -translate-x-1/2 -translate-y-1/2 object-cover"
          />
        </div>
      )}
      <div className="harbor-scrim-side absolute inset-0" />
      <div className="harbor-scrim-bottom absolute inset-x-0 bottom-0 h-3/4" />
      <MetaAwardsCorner meta={meta} imdbId={resolvedImdb} at="bottom-[88px] end-gutter" />

      <div className="relative flex h-full items-end px-gutter pb-[88px]">
        <div className="flex w-[min(760px,62vw)] flex-col">
          <span className="text-field font-medium text-ink-muted">
            {t(eyebrow)}
          </span>
          <TitlePlate meta={meta} active={active} />
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-field font-medium text-ink">
            {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
            {meta.runtime && <span>{runtimeText(meta.runtime)}</span>}
            {settings.showImdbBadge && imdbRating && (
              <span className="flex items-center gap-1.5">
                <ImdbIcon className="h-[14px] w-auto rounded-[2px]" />
                <span className="font-semibold text-ink">{imdbRating}</span>
              </span>
            )}
            {meta.genres && meta.genres.length > 0 && (
              <span className="text-ink-muted">{meta.genres.slice(0, 3).map((g) => uiText(g)).join(" · ")}</span>
            )}
          </div>
          {story && <p className="mt-4 line-clamp-3 text-subtitle leading-[1.75] text-ink-muted">{story}</p>}
          <div className="mt-7 flex items-center gap-3">
            <button
              onClick={() => openPicker(meta, smartPlayEpisode(meta), { autoPlay: settings.instantPlay })}
              className="btn btn-lg btn-primary"
            >
              <Play size={17} fill="currentColor" />
              <Kashida max={1}>{t("Play")}</Kashida>
            </button>
            <button
              onClick={() => openMeta(meta)}
              className="btn btn-lg btn-glass"
            >
              <Info size={16} strokeWidth={2} />
              {t("More info")}
              <ChevronRight size={15} strokeWidth={2} className="dir-icon opacity-65" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
