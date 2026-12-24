import { Kashida } from "@/components/kashida";
import { Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HeroPager } from "@/components/hero-pager";
import { HeroPicture } from "@/components/hero-picture";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import { MetaAwardsCorner } from "@/components/meta-awards-corner";
import { TitlePlate } from "@/components/title-plate";
import type { Meta } from "@/lib/cinemeta";
import { useT, t as uiText } from "@/lib/i18n";
import { useTmdbImdbId } from "@/lib/providers/tmdb";
import { useImdbRating } from "@/lib/imdb-rating";
import { useSettings } from "@/lib/settings";
import { smartPlayEpisode } from "@/lib/smart-play";
import { SLIDE_EASE, SLIDE_MS, useBanner } from "@/lib/use-banner";
import { useView } from "@/lib/view";
import { observe, usePageVisible } from "@/lib/visibility";

const ROTATE_MS = 9500;
/** The middle picture's share of the row; the rest shows its neighbours. */
const WIDE = "min(78%, 1560px)";
const HEIGHT = "h-[clamp(320px,calc(100vh-480px),620px)]";
const GAP = 20;
export function PeekHero({ slides, tools }: { slides: Meta[]; /** what the page shows at the end of the banner's last line */ tools?: ReactNode }) {
  const [at, setActive] = useState(0);
  const active = at < slides.length ? at : 0;
  const [paused, setPaused] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const pageVisible = usePageVisible();
  const ref = useRef<HTMLDivElement>(null);
  // Two on each side: the outer ones come into sight while the banner moves.
  const banner = useBanner({ ids: slides.map((m) => m.id), active, onActive: setActive, reach: 2 });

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
    <div
      ref={ref}
      className="flex flex-col gap-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {slides.length === 0 ? (
        <div className={`rounded-xl bg-elevated/30 ${HEIGHT}`} />
      ) : (
        <div
          {...banner.dragHandlers}
          className={`relative touch-pan-y select-none overflow-hidden rounded-xl ${HEIGHT} ${
            slides.length < 2 ? "" : dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          {slides.map((m, i) => {
            const place = banner.placeOf(i);
            if (place === undefined) return null;
            const { transform, transition, ...style } = banner.slideStyle(i, GAP);
            return (
              <div
                key={m.id}
                data-slide={place}
                className="picture-fade absolute inset-y-0 left-1/2 overflow-hidden rounded-xl"
                style={{
                  ...style,
                  width: WIDE,
                  transform: `translateX(-50%) ${transform}`,
                  transition: transition === "none" ? transition : `${transition}, opacity ${SLIDE_MS}ms ${SLIDE_EASE}`,
                  opacity: place === 0 ? 1 : 0.4,
                  zIndex: place === 0 ? 10 : 5,
                }}
              >
                <PeekSlide meta={m} active={place === 0} onSelect={() => banner.jump(i)} onReady={banner.onReady} />
              </div>
            );
          })}
        </div>
      )}
      <HeroPager count={slides.length} active={banner.pointed} onJump={banner.jump} end={tools} centred />
    </div>
  );
}

function PeekSlide({
  meta,
  active,
  onSelect,
  onReady,
}: {
  meta: Meta;
  active: boolean;
  onSelect: () => void;
  onReady: (id: string) => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { openMeta, openPicker } = useView();
  const resolvedImdb = useTmdbImdbId(meta.id);
  const imdbRating = useImdbRating(meta, resolvedImdb);
  const bg = meta.background || meta.poster;

  return (
    <div onClick={() => (active ? openMeta(meta) : onSelect())} className="absolute inset-0">
      {bg && (
        <HeroPicture
          owner={meta.id}
          url={bg}
          fallback={meta.poster}
          fullQuality={settings.heroFullQuality}
          onReady={() => onReady(meta.id)}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-canvas/95 via-canvas/35 via-40% to-transparent to-75%" />
      {active && <MetaAwardsCorner meta={meta} imdbId={resolvedImdb} />}
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 px-10 pb-9">
        {/* Only the edge of a neighbour is in sight, so its title would be cut in mid-word. */}
        <div className="transition-opacity duration-500" style={{ opacity: active ? 1 : 0 }} aria-hidden={!active}>
          <TitlePlate meta={meta} size="card" as="h3" active={active} />
        </div>
        {active && (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-field font-medium text-ink">
              {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
              {imdbRating && (
                <span className="flex items-center gap-2">
                  <ImdbIcon className="h-[16px] w-auto rounded-[2px]" />
                  {imdbRating}
                </span>
              )}
              {meta.genres && meta.genres.length > 0 && (
                <span className="text-ink-muted">{meta.genres.slice(0, 2).map((g) => uiText(g)).join(" · ")}</span>
              )}
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  openPicker(meta, smartPlayEpisode(meta), { autoPlay: settings.instantPlay });
                }}
                className="btn btn-primary"
              >
                <Play size={16} fill="currentColor" />
                <Kashida max={1}>{t("Play")}</Kashida>
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  openMeta(meta);
                }}
                className="btn btn-glass"
              >
                {t("Episodes")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
