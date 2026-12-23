import { useEffect, useRef, useState } from "react";
import { observe, usePageVisible } from "@/lib/visibility";
import { isRtl, useT, useUiLanguage } from "@/lib/i18n";
import { Hero } from "./hero";
import { keepShown, type Slide } from "@/views/home/hero-slides";

const EASE_OUT = "cubic-bezier(0.32, 0.72, 0.24, 1)";
const DRAG_BUDGE = 6;
const SNAP_RATIO = 0.18;
const FLICK_VELOCITY = 0.45;
const SLIDE_GAP_PX = 22;
/** How long each slide stays; the active dot fills up over this time. */
const SLIDE_MS = 13000;

export function HeroCarousel({ slides: given, full = false, fullQuality = false }: { slides: Slide[]; full?: boolean; fullQuality?: boolean }) {
  // A new list replaces the slides around the one on screen, which stays.
  const [shown, setShown] = useState({ given, slides: given, active: 0 });
  if (shown.given !== given) setShown({ given, ...keepShown(shown.slides, shown.active, given) });
  const { slides, active } = shown;
  const setActive = (next: number | ((a: number) => number)) =>
    setShown((s) => ({ ...s, active: typeof next === "function" ? next(s.active) : next }));
  const [paused, setPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [offset, setOffset] = useState(0);
  const [inViewport, setInViewport] = useState(true);
  const pageVisible = usePageVisible();
  const t = useT();
  const rtl = isRtl(useUiLanguage());

  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    return observe(el, setInViewport);
  }, []);
  const startX = useRef(0);
  const lastX = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  const moved = useRef(false);
  const widthRef = useRef(0);

  // The active dot's bar drives the rotation: when it is full the next
  // slide comes. It keeps running under the mouse (a frozen bar looks like a
  // hang) and only waits while the banner is dragged, off screen or hidden.
  const running = !(dragging || !inViewport || !pageVisible);
  void paused;

  useEffect(() => {
    if (active >= slides.length) setActive(0);
  }, [slides.length, active]);

  if (slides.length === 0) {
    return (
      <div className={`animate-pulse border border-edge-soft bg-elevated/30 ${full ? "min-h-[clamp(620px,88vh,1070px)] rounded-none" : "min-h-[clamp(660px,74vh,930px)] rounded-[28px]"}`} />
    );
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (slides.length < 2) return;
    widthRef.current = viewportRef.current?.clientWidth ?? 1000;
    setDragging(true);
    moved.current = false;
    startX.current = e.clientX;
    lastX.current = e.clientX;
    lastT.current = performance.now();
    velocity.current = 0;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dx = e.clientX - startX.current;
    if (Math.abs(dx) > DRAG_BUDGE) {
      if (!moved.current) {
        try {
          viewportRef.current?.setPointerCapture(e.pointerId);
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

    const W = widthRef.current || 1000;
    let next = dx;
    if (active === 0 && dx > 0) next = rubberBand(dx, W);
    else if (active === slides.length - 1 && dx < 0) next = -rubberBand(-dx, W);
    setOffset(next);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    try {
      if (viewportRef.current?.hasPointerCapture?.(e.pointerId)) {
        viewportRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {}
    setDragging(false);
    const W = widthRef.current || 1000;
    const distance = offset;
    const threshold = W * SNAP_RATIO;
    const v = velocity.current;
    const wantNext = (distance < -threshold || v < -FLICK_VELOCITY) && active < slides.length - 1;
    const wantPrev = (distance > threshold || v > FLICK_VELOCITY) && active > 0;
    if (wantNext) setActive(active + 1);
    else if (wantPrev) setActive(active - 1);
    setOffset(0);
  };

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (moved.current) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const trackTransform = `translate3d(calc(${-active * 100}% + ${offset - active * SLIDE_GAP_PX}px), 0, 0)`;

  return (
    <div
      className={full ? "relative" : "flex flex-col gap-5"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        ref={viewportRef}
        dir="ltr"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        className={`relative overflow-hidden ${full ? "rounded-none" : "rounded-[28px]"} ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        } select-none`}
        style={{ touchAction: "pan-y" }}
      >
        <div
          className="flex"
          dir="ltr"
          style={{
            gap: `${SLIDE_GAP_PX}px`,
            transform: trackTransform,
            transition: dragging ? "none" : `transform 720ms ${EASE_OUT}`,
            willChange: "transform",
          }}
        >
          {slides.map((s, i) => {
            const isActive = i === active;
            const distance = Math.abs(i - active);
            const shouldMount = distance <= 1 || dragging;
            return (
              <div
                key={s.meta.id}
                dir={rtl ? "rtl" : "ltr"}
                aria-hidden={!isActive}
                className="w-full shrink-0"
                style={{
                  opacity: dragging ? 1 : isActive ? 1 : 0.42,
                  transition: dragging ? "none" : `opacity 700ms ${EASE_OUT}`,
                  pointerEvents: isActive ? "auto" : "none",
                  zIndex: 10 - distance,
                }}
              >
                {shouldMount ? (
                  <Hero
                    meta={s.meta}
                    rank={s.rank}
                    noLogo={s.noLogo}
                    active={isActive}
                    loadBackdrop={distance <= 1}
                    full={full}
                    fullQuality={fullQuality}
                  />
                ) : (
                  <div className={`w-full bg-elevated/30 ${full ? "h-[clamp(620px,88vh,1070px)] rounded-none" : "h-[clamp(660px,74vh,930px)] rounded-[28px]"}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>
      {slides.length > 1 && (
        <div
          className={`flex justify-center gap-2.5 ${
            full ? "absolute bottom-4 inset-x-0" : "pt-1"
          }`}
        >
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => setActive(i)}
              aria-label={t("Slide {n}", { n: i + 1 })}
              className={`relative h-[5px] overflow-hidden rounded-full shadow-[0_1px_6px_rgba(0,0,0,0.5)] transition-[width,background-color] duration-500 ease-out ${
                i === active ? "w-14 bg-white/25" : "w-6 bg-white/35 hover:bg-white/60"
              }`}
            >
              {i === active && (
                // scaled, not resized: the GPU animates it without relaying
                // out the page every frame, so it moves smoothly
                <span
                  key={`${active}-${slides.length}`}
                  className="harbor-hero-fill absolute inset-0 rounded-full bg-accent"
                  style={{
                    animation: `harbor-hero-progress ${SLIDE_MS}ms linear forwards`,
                    animationPlayState: running ? "running" : "paused",
                  }}
                  onAnimationEnd={() => setActive((a) => (a + 1) % slides.length)}
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function rubberBand(distance: number, dim: number, c = 0.55): number {
  return (1 - 1 / (distance / dim / c + 1)) * dim * c;
}
