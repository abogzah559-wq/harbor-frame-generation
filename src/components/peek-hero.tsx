import { Kashida } from "@/components/kashida";
import { Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HeroPager } from "@/components/hero-pager";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import { MetaAwardsCorner } from "@/components/meta-awards-corner";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { useT, t as uiText } from "@/lib/i18n";
import { tmdbLogo, useTmdbImdbId } from "@/lib/providers/tmdb";
import { useImdbRating } from "@/lib/imdb-rating";
import { useSettings } from "@/lib/settings";
import { smartPlayEpisode } from "@/lib/smart-play";
import { useView } from "@/lib/view";
import { observe, usePageVisible } from "@/lib/visibility";

const ROTATE_MS = 9500;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";
/** The middle picture's share of the row; the rest shows its neighbours. */
const WIDE = "min(78%, 1560px)";
const HEIGHT = "h-[clamp(320px,calc(100vh-480px),620px)]";
const GAP = 20;
const DRAG_THRESHOLD = 8;
const SNAP_FRACTION = 0.15;
const FLICK_VELOCITY = 0.45;

export function PeekHero({ slides, tools }: { slides: Meta[]; /** what the page shows at the end of the banner's last line */ tools?: ReactNode }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [inViewport, setInViewport] = useState(true);
  const pageVisible = usePageVisible();
  const ref = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const startX = useRef(0);
  const lastX = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  const moved = useRef(false);
  const widthRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observe(el, setInViewport);
  }, []);

  useEffect(() => {
    if (paused || dragging || !inViewport || !pageVisible || slides.length < 2) return;
    const id = setInterval(() => setActive((a) => (a + 1) % slides.length), ROTATE_MS);
    return () => clearInterval(id);
  }, [paused, dragging, inViewport, pageVisible, slides.length]);

  useEffect(() => {
    if (active >= slides.length) setActive(0);
  }, [slides.length, active]);

  if (slides.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <div className={`harbor-loading rounded-xl ${HEIGHT}`} />
        <HeroPager count={0} active={0} onJump={setActive} end={tools} centred />
      </div>
    );
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || slides.length < 2) return;
    widthRef.current = trackRef.current?.clientWidth ?? 1000;
    setDragging(true);
    moved.current = false;
    startX.current = e.clientX;
    lastX.current = e.clientX;
    lastT.current = performance.now();
    velocity.current = 0;
    setDragOffset(0);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - startX.current;
    if (Math.abs(dx) > DRAG_THRESHOLD) {
      if (!moved.current) {
        try {
          trackRef.current?.setPointerCapture(e.pointerId);
        } catch {}
      }
      moved.current = true;
    }
    const now = performance.now();
    const dt = now - lastT.current;
    if (dt > 0) {
      const inst = (e.clientX - lastX.current) / dt;
      velocity.current = velocity.current * 0.6 + inst * 0.4;
    }
    lastX.current = e.clientX;
    lastT.current = now;
    setDragOffset(dx);
  };

  const endDrag = () => {
    if (!dragging) return;
    setDragging(false);
    const total = widthRef.current || 1000;
    const dx = dragOffset;
    const flick = Math.abs(velocity.current) > FLICK_VELOCITY;
    const passed = Math.abs(dx) > total * SNAP_FRACTION;
    if (flick || passed) {
      const dir = dx < 0 ? 1 : -1;
      setActive((a) => (a + dir + slides.length) % slides.length);
    }
    setDragOffset(0);
    velocity.current = 0;
  };

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (moved.current) {
      e.stopPropagation();
      e.preventDefault();
      moved.current = false;
    }
  };

  return (
    <div
      ref={ref}
      className="flex flex-col gap-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        ref={trackRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        className={`relative overflow-hidden rounded-xl ${HEIGHT} ${
          dragging ? "cursor-grabbing" : slides.length > 1 ? "cursor-grab" : ""
        } select-none`}
        style={{ touchAction: "pan-y" }}
      >
        {slides.map((m, i) => {
          const offset = computeOffset(i, active, slides.length);
          return (
            <PeekSlide
              key={m.id}
              meta={m}
              offset={offset}
              active={i === active}
              dragging={dragging}
              dragOffsetPx={dragOffset}
              onSelect={() => setActive(i)}
            />
          );
        })}
      </div>
      <HeroPager count={slides.length} active={active} onJump={setActive} end={tools} centred />
    </div>
  );
}

function computeOffset(index: number, active: number, total: number): number {
  let raw = index - active;
  if (raw > total / 2) raw -= total;
  if (raw < -total / 2) raw += total;
  return raw;
}

function PeekSlide({
  meta,
  offset,
  active,
  dragging,
  dragOffsetPx,
  onSelect,
}: {
  meta: Meta;
  offset: number;
  active: boolean;
  dragging: boolean;
  dragOffsetPx: number;
  onSelect: () => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { openMeta, openPicker } = useView();
  const resolvedImdb = useTmdbImdbId(meta.id);
  const imdbRating = useImdbRating(meta, resolvedImdb);
  const [logo, setLogo] = useState<string | undefined>(meta.logo);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const bg = upsizeTmdb(meta.background || meta.poster);

  useEffect(() => {
    if (logo) return;
    let cancelled = false;
    const isTmdb = meta.id.startsWith("tmdb:");
    const lookup = isTmdb
      ? tmdbLogo(settings.tmdbKey, meta.id, meta.originalLanguage)
      : fetchMeta(narrowMediaType(meta.type), meta.id).then((full) => full?.logo);
    lookup
      .then((url) => {
        if (cancelled || !url) return;
        setLogo(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [meta.id, meta.type, logo, settings.tmdbKey]);

  const visible = Math.abs(offset) <= 1;
  if (!visible) return null;

  const dragPx = dragging ? dragOffsetPx : 0;
  const opacity = active ? 1 : 0.4;
  const z = active ? 10 : 5;

  return (
    <div
      onClick={() => (active ? openMeta(meta) : onSelect())}
      className="absolute inset-y-0 left-1/2 overflow-hidden rounded-xl"
      style={{
        width: WIDE,
        transform: `translateX(calc(-50% + ${offset * 100}% + ${offset * GAP}px + ${dragPx}px))`,
        transition: dragging
          ? "none"
          : `transform 720ms ${EASE}, opacity 720ms ${EASE}`,
        opacity,
        zIndex: z,
      }}
    >
      {bg && (
        <img
          src={bg}
          alt=""
          decoding="async"
          fetchPriority={active ? "high" : "low"}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-canvas/95 via-canvas/35 via-40% to-transparent to-75%" />
      {active && <MetaAwardsCorner meta={meta} imdbId={resolvedImdb} />}
      <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 px-10 pb-9">
        {/* Only the edge of a neighbour is in sight, so its title would be cut in mid-word. */}
        <div
          className="flex min-h-[68px] items-end transition-opacity duration-500"
          style={{ opacity: active ? 1 : 0 }}
          aria-hidden={!active}
        >
          {logo ? (
            <img
              src={logo}
              alt={meta.name}
              decoding="async"
              onLoad={() => setLogoLoaded(true)}
              className="max-h-[80px] w-auto max-w-[360px] object-contain object-left rtl:object-right drop-shadow-[0_4px_18px_rgba(0,0,0,0.55)]"
              style={{
                opacity: logoLoaded ? 1 : 0,
                transition: "opacity 320ms ease-out",
              }}
            />
          ) : (
            <h3 data-no-translate className="title-room line-clamp-2 font-display text-[clamp(34px,3.4vw,72px)] font-bold leading-[1.4] text-ink">
              <Kashida>{meta.name}</Kashida>
            </h3>
          )}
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

function upsizeTmdb(url?: string): string | undefined {
  if (!url) return url;
  return url.replace("/t/p/w780/", "/t/p/w1280/");
}
