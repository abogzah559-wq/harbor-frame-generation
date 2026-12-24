import { FitText } from "@/components/fit-text";
import { Kashida } from "@/components/kashida";
import {
  Children,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT, t as uiText } from "@/lib/i18n";
import { pageWidth, POSTER_BASE, rowLayout, type RowLayout, type RowShape } from "@/lib/row-layout";
import { useSettings } from "@/lib/settings";
import { isFar } from "@/lib/visibility";
import { useView } from "@/lib/view";

/** Cards past the visible ones that are drawn ahead, on both sides. */
const AHEAD = 3;

const RowTrackContext = createContext<HTMLDivElement | null>(null);
export const ScrollRootContext = createContext<HTMLElement | null>(null);

function LazyChild({
  children,
  eager,
  ahead,
  shape,
  span,
}: {
  children: ReactNode;
  /** in the part of the row that is on screen at first: drawn with the row */
  eager: boolean;
  /** pixels past the row's edges that count as on screen */
  ahead: number;
  shape: RowShape;
  span?: string;
}) {
  const root = useContext(RowTrackContext);
  const [reached, setReached] = useState(eager);
  const visible = reached || eager;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (eager) setReached(true);
  }, [eager]);
  useEffect(() => {
    if (visible) return;
    if (!root) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setReached(true);
      },
      { root, rootMargin: `${ahead}px` },
    );
    io.observe(el);
    const recheck = window.setTimeout(() => {
      if (isFar(el)) return;
      const rect = el.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      const near = ahead;
      const within =
        rect.right > rr.left - near &&
        rect.left < rr.right + near &&
        rect.bottom > rr.top - near &&
        rect.top < rr.bottom + near;
      if (within) setReached(true);
    }, 400);
    return () => {
      io.disconnect();
      window.clearTimeout(recheck);
    };
  }, [root, visible, ahead]);

  return (
    <div
      ref={ref}
      style={{
        ...(span ? { gridColumn: span } : undefined),
        contentVisibility: visible ? "visible" : "auto",
        containIntrinsicSize: visible ? undefined : "auto 200px",
      }}
    >
      {visible ? children : <Skeleton shape={shape} />}
    </div>
  );
}

/** The place of a card that is still out of sight: nothing moves in it, there
 *  can be hundreds of them on a page. */
function Skeleton({ shape }: { shape: RowShape }) {
  const { settings } = useSettings();
  if (shape === "service") return <div className="harbor-plate h-20 w-full rounded-lg" />;
  if (shape === "rank") return <div className="harbor-plate ms-[46%] aspect-[2/3] w-[54%] rounded-[var(--poster-radius,12px)]" />;
  if (shape === "tile") return <div className="harbor-plate aspect-[5/4] w-full rounded-xl" />;
  if (shape === "wide" || shape === "tall") return <div className={`harbor-plate w-full rounded-xl ${shape === "wide" ? "aspect-[16/9]" : "aspect-[2/3]"}`} />;
  const wide = shape === "landscape";
  return (
    <div className="flex w-full min-w-0 flex-col gap-2.5">
      <div className={`harbor-plate rounded-[var(--poster-radius,12px)] ${wide ? "aspect-[16/9]" : "aspect-[2/3]"}`} />
      {(wide || !settings.hidePosterTitles) && <div className="harbor-plate h-3 w-3/5 rounded-full" />}
    </div>
  );
}

export function Row({
  title,
  className = "",
  min = POSTER_BASE,
  shape = "portrait",
  scrollKey,
  arrowsAlways = false,
  arrowsAt,
  children,
  onEndReached,
  onViewAll,
  viewAllLabel = "View all",
  headerRight,
  titleClassName = "text-ink",
  titleScale = 1,
  layout: given,
}: {
  title?: React.ReactNode;
  className?: string;
  min?: number;
  shape?: RowShape;
  alwaysActive?: boolean;
  arrowsAlways?: boolean;
  /** Height of the arrows' middle, for cards that have text at their own middle. */
  arrowsAt?: number;
  scrollKey?: string;
  children: React.ReactNode;
  onEndReached?: () => void;
  onViewAll?: () => void;
  viewAllLabel?: string;
  headerRight?: React.ReactNode;
  titleClassName?: string;
  titleScale?: number;
  /** For a row that has only a part of the page's width: the cards as wide as
   *  in the rows around it. Otherwise they are made for the row's own width. */
  layout?: RowLayout;
}) {
  const { settings } = useSettings();
  const t = useT();
  const base = Math.max(72, min * settings.posterScale);
  const [own, setOwn] = useState<RowLayout>(() => rowLayout(pageWidth(), base, shape));
  const { cell, gap, count: fits } = given ?? own;
  const bleed = Math.min(20, Math.floor(gap) - 2);
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [trackEl, setTrackEl] = useState<HTMLDivElement | null>(null);
  const trackCb = useCallback((el: HTMLDivElement | null) => {
    trackRef.current = el;
    setTrackEl(el);
  }, []);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const onEndRef = useRef(onEndReached);
  useEffect(() => {
    onEndRef.current = onEndReached;
  });

  const measure = () => {
    const container = containerRef.current;
    if (!container) return;
    const available = container.clientWidth;
    if (available <= 0) return;
    const next = rowLayout(available, base, shape);
    setOwn((was) => (was.count === next.count && was.cell === next.cell && was.gap === next.gap ? was : next));
  };

  const isRtlTrack = (el: HTMLDivElement) => getComputedStyle(el).direction === "rtl";
  const readPos = (el: HTMLDivElement) => (isRtlTrack(el) ? -el.scrollLeft : el.scrollLeft);
  const writePos = (el: HTMLDivElement, pos: number) => {
    el.scrollLeft = isRtlTrack(el) ? -pos : pos;
  };

  const measureScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const pos = readPos(el);
    setCanPrev(pos > 1);
    const remaining = el.scrollWidth - el.clientWidth - pos;
    setCanNext(remaining > 1);
    if (el.clientWidth > 0 && remaining < 800) onEndRef.current?.();
  };

  const childCount = Children.count(children);
  const restoredRef = useRef(false);
  const userInteractedRef = useRef(false);
  const { rememberRowScroll, recallRowScroll } = useView();
  /** False until the row was laid out: one that is far from the screen waits. */
  const settled = useRef(false);
  const settle = () => {
    settled.current = true;
    measure();
    measureScroll();
    if (!trackEl) return;
    if (scrollKey && !restoredRef.current && childCount > 0) {
      const n = recallRowScroll(scrollKey);
      const max = trackEl.scrollWidth - trackEl.clientWidth;
      const target = n != null && n > 0 && max > 0 ? Math.min(n, max) : 0;
      if (readPos(trackEl) !== target) writePos(trackEl, target);
      restoredRef.current = true;
      // The place somebody left the row at is theirs: new cards do not reset it.
      if (target > 0) userInteractedRef.current = true;
      return;
    }
    if (!userInteractedRef.current && readPos(trackEl) !== 0) {
      writePos(trackEl, 0);
    }
  };
  const latestSettle = useRef(settle);
  latestSettle.current = settle;
  useLayoutEffect(() => {
    if (containerRef.current && !isFar(containerRef.current)) settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [children, childCount, cell, gap, trackEl, scrollKey, recallRowScroll, base]);

  useEffect(() => {
    const container = containerRef.current;
    const track = trackRef.current;
    if (!container || !track) return;
    let roRaf: number | null = null;
    // Also says when a row that was far away is laid out for the first time.
    const ro = new ResizeObserver(() => {
      if (roRaf != null) return;
      roRaf = requestAnimationFrame(() => {
        roRaf = null;
        if (!settled.current) return latestSettle.current();
        measure();
        measureScroll();
      });
    });
    ro.observe(container);
    ro.observe(track);
    let saveTimer: number | null = null;
    let scrollRaf: number | null = null;
    const onScroll = () => {
      if (scrollRaf == null) {
        scrollRaf = requestAnimationFrame(() => {
          scrollRaf = null;
          measureScroll();
        });
      }
      if (!scrollKey) return;
      if (saveTimer != null) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        saveTimer = null;
        rememberRowScroll(scrollKey, readPos(track));
      }, 200);
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    const markInteracted = () => {
      userInteractedRef.current = true;
    };
    let wheelSettle: number | null = null;
    const onWheel = (e: WheelEvent) => {
      userInteractedRef.current = true;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      if (rafId.current != null && Math.abs(e.deltaX) < 4) return;
      cancelGlide();
      track.style.scrollSnapType = "none";
      track.style.scrollBehavior = "auto";
      if (wheelSettle != null) window.clearTimeout(wheelSettle);
      wheelSettle = window.setTimeout(() => {
        wheelSettle = null;
        const stride = strideRef.current;
        const max = track.scrollWidth - track.clientWidth;
        if (max <= 0 || stride <= 0) {
          track.style.scrollSnapType = "";
          track.style.scrollBehavior = "";
          return;
        }
        const pos = readPos(track);
        const aligned = Math.max(0, Math.min(Math.round(pos / stride) * stride, max));
        const target = max - pos < stride * 0.5 ? max : aligned;
        glideTo(track, target, true);
      }, 200);
    };
    track.addEventListener("wheel", onWheel, { passive: true });
    track.addEventListener("pointerdown", markInteracted);
    track.addEventListener("keydown", markInteracted);
    const onReset = (e: Event) => {
      const detail = (e as CustomEvent<{ prefix?: string }>).detail;
      if (!scrollKey) return;
      if (!detail?.prefix || !scrollKey.startsWith(detail.prefix)) return;
      if (saveTimer != null) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
      writePos(track, 0);
      rememberRowScroll(scrollKey, 0);
      userInteractedRef.current = false;
      measureScroll();
    };
    window.addEventListener("harbor:reset-row-scrolls", onReset);
    return () => {
      ro.disconnect();
      if (roRaf != null) cancelAnimationFrame(roRaf);
      if (scrollRaf != null) cancelAnimationFrame(scrollRaf);
      track.removeEventListener("scroll", onScroll);
      track.removeEventListener("wheel", onWheel);
      track.removeEventListener("pointerdown", markInteracted);
      track.removeEventListener("keydown", markInteracted);
      window.removeEventListener("harbor:reset-row-scrolls", onReset);
      if (saveTimer != null) window.clearTimeout(saveTimer);
      if (wheelSettle != null) window.clearTimeout(wheelSettle);
      if (rafId.current != null) cancelAnimationFrame(rafId.current);
      if (scrollKey && readPos(track) > 0) {
        rememberRowScroll(scrollKey, readPos(track));
      }
    };
  }, [scrollKey, rememberRowScroll]);

  const scroll = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    userInteractedRef.current = true;
    // From where a running glide is going, so quick presses add up. Not scrollBy:
    // cards that arrive meanwhile would push it past others.
    const from = rafId.current != null ? goal.current : readPos(el);
    const stride = strideRef.current;
    const max = el.scrollWidth - el.clientWidth;
    cancelGlide();
    el.style.scrollSnapType = "none";
    el.style.scrollBehavior = "auto";
    glideTo(el, Math.max(0, Math.min(Math.round((from + dir * el.clientWidth) / stride) * stride, max)));
  };

  const drag = useRef({
    active: false,
    moved: false,
    startX: 0,
    startScroll: 0,
    pointerId: -1,
    lastX: 0,
    lastT: 0,
    vel: 0,
  });
  const rafId = useRef<number | null>(null);
  /** Where the running glide ends. */
  const goal = useRef(0);
  const strideRef = useRef(cell + gap);
  strideRef.current = cell + gap;

  const cancelGlide = () => {
    if (rafId.current != null) {
      cancelAnimationFrame(rafId.current);
      rafId.current = null;
    }
  };

  const glideTo = (el: HTMLDivElement, target: number, snappy = false) => {
    goal.current = target;
    const rtl = isRtlTrack(el);
    const start = rtl ? -el.scrollLeft : el.scrollLeft;
    const distance = target - start;
    if (Math.abs(distance) < 2) {
      el.style.scrollSnapType = "";
      el.style.scrollBehavior = "";
      return;
    }
    const startTime = performance.now();
    const duration = snappy
      ? Math.max(140, Math.min(300, Math.abs(distance) * 0.9))
      : Math.max(280, Math.min(620, 260 + Math.abs(distance) * 0.45));
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = start + distance * eased;
      el.scrollLeft = rtl ? -next : next;
      if (t < 1) {
        rafId.current = requestAnimationFrame(tick);
      } else {
        rafId.current = null;
        el.style.scrollSnapType = "";
        el.style.scrollBehavior = "";
      }
    };
    rafId.current = requestAnimationFrame(tick);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    if (!(e.target as Element).closest("button, [role=button]")) return;
    const el = trackRef.current;
    if (!el) return;
    cancelGlide();
    drag.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startScroll: el.scrollLeft,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastT: performance.now(),
      vel: 0,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = trackRef.current;
    if (!d.active || !el) return;
    const dx = e.clientX - d.startX;
    if (!d.moved && Math.abs(dx) < 6) return;
    if (!d.moved) {
      d.moved = true;
      el.style.scrollSnapType = "none";
      el.style.scrollBehavior = "auto";
      try {
        el.setPointerCapture(d.pointerId);
      } catch {
        /* ignore */
      }
    }
    const now = performance.now();
    const dt = now - d.lastT;
    if (dt > 0) {
      const instant = (e.clientX - d.lastX) / dt;
      d.vel = d.vel * 0.55 + instant * 0.45;
    }
    d.lastX = e.clientX;
    d.lastT = now;
    el.scrollLeft = d.startScroll - dx;
  };

  const endDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const el = trackRef.current;
    d.active = false;
    if (!d.moved || !el) {
      setTimeout(() => {
        drag.current.moved = false;
      }, 0);
      return;
    }
    try {
      if (e) el.releasePointerCapture(d.pointerId);
    } catch {
      /* ignore */
    }

    const friction = 0.004;
    const v = d.vel;
    const projection = -((v * Math.abs(v)) / (2 * friction));
    const projectedRaw = el.scrollLeft + projection;
    const projected = isRtlTrack(el) ? -projectedRaw : projectedRaw;
    const stride = cell + gap;
    const max = el.scrollWidth - el.clientWidth;
    const targetIdx = Math.round(projected / stride);
    const target = Math.max(0, Math.min(targetIdx * stride, max));
    glideTo(el, target);

    setTimeout(() => {
      drag.current.moved = false;
    }, 0);
  };

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (drag.current.moved) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  return (
    <div className={`flex min-w-0 flex-col gap-4 ${className}`}>
      {(title || onViewAll || headerRight) && (
        // above the row before it, whose cards reach a little past their place
        // On a line that another row shares, "view all" stays beside its own title.
        <div className={`relative z-[1] flex items-baseline gap-4 ${given ? "" : "justify-between"}`}>
          {title && (
            <div className={`min-w-0 ${given ? "" : "flex-1"}`}>
              <FitText
                as="h3"
                min={0.7}
                dir="rtl"
                className={`font-bold leading-[1.4] tracking-tight ${titleClassName}`}
                style={{ fontSize: `${Math.round(24 * settings.rowTitleScale * titleScale)}px` }}
              >
                {typeof title === "string" ? <bdi><Kashida>{uiText(title)}</Kashida></bdi> : title}
              </FitText>
            </div>
          )}
          {(onViewAll || headerRight) && (
            // The title alone makes the height: cards of rows side by side are level.
            <div className="-my-2 flex shrink-0 items-center gap-3">
              {headerRight}
              {onViewAll && (
                <button
                  type="button"
                  onClick={onViewAll}
                  className="group/va -me-1 inline-flex h-9 shrink-0 items-center gap-1 text-label font-medium text-ink-muted transition-colors hover:text-ink"
                >
                  {t(viewAllLabel)}
                  <ChevronRight
                    size={14}
                    strokeWidth={2.2}
                    className="dir-icon transition-transform duration-200 group-hover/va:translate-x-0.5"
                  />
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <div ref={containerRef} className="group/row relative min-w-0">
        <RowTrackContext.Provider value={trackEl}>
          <div
            ref={trackCb}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClickCapture={onClickCapture}
            onDragStart={(e) => e.preventDefault()}
            className="harbor-row-track grid grid-flow-col items-start overflow-x-auto pb-10 pt-5 -mb-10 -mt-5 [scroll-snap-type:x_mandatory] [&>*]:[scroll-snap-align:start] [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] [overflow-anchor:none] [overscroll-behavior-x:contain] [&_img]:select-none [&_img]:[-webkit-user-drag:none]"
            style={{
              gridAutoColumns: `${cell}px`,
              columnGap: gap,
              // Room for shadows and rings, never so much that the next card looks in.
              paddingInline: bleed,
              marginInline: -bleed,
              scrollPaddingInline: bleed,
              contain: "layout style",
            }}
          >
            {Children.map(children, (child, i) => {
              const span = isValidElement(child)
                ? (child.props as { style?: { gridColumn?: string } }).style?.gridColumn
                : undefined;
              return (
                <LazyChild
                  eager={i < fits + AHEAD}
                  ahead={AHEAD * (cell + gap)}
                  shape={shape}
                  span={span}
                >
                  {child}
                </LazyChild>
              );
            })}
          </div>
        </RowTrackContext.Provider>
        <EdgeArrow side="left" visible={canPrev} always={arrowsAlways} at={arrowsAt} onClick={() => scroll(-1)} />
        <EdgeArrow side="right" visible={canNext} always={arrowsAlways} at={arrowsAt} onClick={() => scroll(1)} />
      </div>
    </div>
  );
}

function EdgeArrow({
  side,
  visible,
  always = false,
  at,
  onClick,
}: {
  side: "left" | "right";
  visible: boolean;
  always?: boolean;
  at?: number;
  onClick: () => void;
}) {
  const t = useT();
  const label = t(side === "left" ? "Previous" : "Next");
  if (always) {
    return (
      <div
        style={at ? { bottom: "auto", height: at * 2 } : undefined}
        className={`pointer-events-none absolute inset-y-0 z-30 flex w-14 items-center transition-opacity duration-200 ${
          side === "left" ? "start-0 justify-start" : "end-0 justify-end"
        } ${visible ? "opacity-100" : "opacity-0"}`}
      >
        <button
          onClick={onClick}
          aria-label={label}
          tabIndex={visible ? 0 : -1}
          className={`harbor-row-arrow mx-1 ${at ? "h-10 w-10" : "h-11 w-11"} flex items-center justify-center rounded-full border border-edge bg-raised text-ink shadow-[0_6px_20px_-6px_rgba(0,0,0,0.6)] transition-transform duration-150 hover:scale-110 active:scale-95 ${
            visible ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {side === "left" ? (
            <ChevronLeft size={22} strokeWidth={2.2} className="dir-icon" />
          ) : (
            <ChevronRight size={22} strokeWidth={2.2} className="dir-icon" />
          )}
        </button>
      </div>
    );
  }
  const sideClass = side === "left" ? "start-0 justify-start" : "end-0 justify-end";
  return (
    <div className={`pointer-events-none absolute inset-y-0 z-30 flex w-14 items-center ${sideClass}`}>
      <button
        onClick={onClick}
        aria-label={label}
        tabIndex={visible ? 0 : -1}
        className={`harbor-row-arrow pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-edge bg-raised text-ink transition-all duration-200 hover:scale-105 ${
          visible ? "opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {side === "left" ? (
          <ChevronLeft size={22} strokeWidth={2.2} className="dir-icon" />
        ) : (
          <ChevronRight size={22} strokeWidth={2.2} className="dir-icon" />
        )}
      </button>
    </div>
  );
}
