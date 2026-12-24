/**
 * The movement of a banner, whatever its slides look like: which one is in the
 * middle, which ones wait beside it, and when the next one may come.
 *
 * A slide only comes once its picture can be drawn, so the banner is never
 * black in between and never shows that something is loading. The slides stand
 * in reading order: in Arabic the next one waits on the left and comes in to
 * the right. The last one is followed by the first, one step like any other.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { isRtl, useUiLanguage } from "@/lib/i18n";
import { useInSight } from "@/lib/visibility";

export const SLIDE_MS = 720;
export const SLIDE_EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";
/** The banner moves on without a slide whose picture does not come; one that was
 *  asked for by hand comes then in any case. */
const WAIT_MS = 6000;
/** Dragged this far, a click is a drag. */
const DRAG_PX = 6;
/** Let go beyond this share of the width, or faster than this, and it moves on. */
const SNAP = 0.18;
const FLICK_PX_MS = 0.45;

type Side = 1 | -1;
type Move = { to: string; side: Side; /** by hand */ asked: boolean };

/** Where each slide stands: 0 in the middle, 1 next, -1 before. Those that are
 *  not in here are not drawn. */
export function placeSlides(
  count: number,
  active: number,
  reach: number,
  taken: Array<{ slide: number; place: number }> = [],
  /** where a slide stood before */
  was: (slide: number) => number | undefined = () => undefined,
): Map<number, number> {
  const places = new Map<number, number>([[active, 0]]);
  const used = new Set([0]);
  const put = (slide: number, place: number) => {
    if (places.has(slide) || used.has(place)) return;
    places.set(slide, place);
    used.add(place);
  };
  for (const { slide, place } of taken) put(slide, place);
  const at = (i: number) => ((i % count) + count) % count;
  for (let k = 1; k <= reach; k++) {
    // With an even number the one farthest away is on both sides: it stays on its own.
    if (at(active + k) === at(active - k) && (was(at(active + k)) ?? 0) < 0) put(at(active - k), -k);
    put(at(active + k), k);
    put(at(active - k), -k);
  }
  return places;
}

export type Banner = {
  active: number;
  /** the slide its lines point to: the one that was asked for, from that moment on */
  pointed: number;
  /** where a slide stands; undefined: it need not be drawn */
  placeOf: (slide: number) => number | undefined;
  /** the picture of the slide with this id can be drawn from now on */
  onReady: (id: string) => void;
  /** by hand */
  jump: (slide: number) => void;
  step: (side: Side) => void;
  /** by itself */
  advance: () => void;
  dragging: boolean;
  /** one slide is on its way out: not the moment to replace them */
  moving: boolean;
  /** how the slide is moved, and the handlers of the element around the slides */
  slideStyle: (slide: number, gap?: number) => React.CSSProperties;
  dragHandlers: Pick<
    React.HTMLAttributes<HTMLDivElement>,
    "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onClickCapture"
  >;
};

export function useBanner({
  ids,
  active,
  onActive,
  reach = 1,
}: {
  ids: string[];
  active: number;
  onActive: (slide: number) => void;
  /** how many slides are drawn on each side */
  reach?: 1 | 2;
}): Banner {
  const sign = isRtl(useUiLanguage()) ? -1 : 1;
  const count = ids.length;
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set());
  const [move, setMove] = useState<Move | null>(null);
  const [leaving, setLeaving] = useState<{ id: string; side: Side } | null>(null);
  const [drag, setDrag] = useState<{ x: number; dx: number } | null>(null);
  const dx = drag?.dx ?? 0;

  const taken: Array<{ slide: number; place: number }> = [];
  const take = (id: string, place: number) => {
    const slide = ids.indexOf(id);
    if (slide >= 0) taken.push({ slide, place });
  };
  if (leaving) take(leaving.id, -leaving.side);
  if (move) take(move.to, move.side);
  // The only other slide stands on the side it is pulled in from.
  if (count === 2 && dx * sign > 0) taken.push({ slide: 1 - active, place: -1 });
  // A slide that goes from one end to the other does so out of sight, at once.
  const before = useRef(new Map<string, number>());
  const places = placeSlides(count, active, reach, taken, (slide) => before.current.get(ids[slide]));
  useLayoutEffect(() => {
    // Only once this has been drawn: drawn again before that, the slide would
    // go the long way through the picture.
    const frame = requestAnimationFrame(() => {
      const drawn = new Map([...places].map(([slide, place]) => [ids[slide], place]));
      before.current = drawn;
      // A slide that is not drawn any more has to get its picture ready again.
      if ([...ready].some((id) => !drawn.has(id))) setReady(new Set([...ready].filter((id) => drawn.has(id))));
    });
    return () => cancelAnimationFrame(frame);
  });

  const commit = useCallback(
    (to: string, side: Side) => {
      setMove(null);
      const slide = ids.indexOf(to);
      if (slide < 0 || slide === active) return;
      setLeaving({ id: ids[active], side });
      onActive(slide);
    },
    [ids, active, onActive],
  );

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(null), SLIDE_MS + 40);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  const here = !!move && ready.has(move.to);
  const dragging = !!drag;
  useEffect(() => {
    // Under the hand nothing moves by itself.
    if (!move || leaving || dragging) return;
    if (here) {
      // Drawn beside the others first, so that it has somewhere to come from.
      let frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => commit(move.to, move.side));
      });
      return () => cancelAnimationFrame(frame);
    }
    const timer = window.setTimeout(() => {
      if (move.asked) return commit(move.to, move.side);
      const after = (ids.indexOf(move.to) + 1) % count;
      setMove({ ...move, to: ids[after === active ? (after + 1) % count : after] });
    }, WAIT_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [move, here, leaving, dragging, active, ids.join("\n")]);

  const go = (to: number, side: Side) =>
    // Asking for the slide that is here takes back what was asked for; the next
    // one still comes when its time is up.
    setMove((m) => (count < 2 ? null : to !== active ? { to: ids[to], side, asked: true } : m?.asked ? null : m));
  /** From the one that was asked for last, so that every press counts. */
  const step = (side: Side) => {
    const from = move?.asked ? ids.indexOf(move.to) : active;
    go((from + side + count) % count, side);
  };

  const onReady = useCallback((id: string) => setReady((r) => (r.has(id) ? r : new Set(r).add(id))), []);

  const hand = useRef({ lastX: 0, lastT: 0, speed: 0, width: 1000, moved: false });
  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDrag(null);
    const { speed, width } = hand.current;
    const far = Math.abs(dx) > width * SNAP || (Math.abs(dx) > DRAG_PX && Math.abs(speed) > FLICK_PX_MS && speed * dx > 0);
    if (!far) return;
    const side: Side = dx * sign < 0 ? 1 : -1;
    const to = ids[(active + side + count) % count];
    if (ready.has(to)) commit(to, side);
    else step(side);
  };

  const asked = move?.asked ? ids.indexOf(move.to) : -1;
  return {
    active,
    pointed: asked >= 0 ? asked : active,
    placeOf: (slide) => places.get(slide),
    onReady,
    jump: (to) => go(to, to > active ? 1 : -1),
    step,
    // One that is already waiting for its picture goes on waiting.
    advance: () => setMove((m) => m ?? (count < 2 ? null : { to: ids[(active + 1) % count], side: 1, asked: false })),
    dragging,
    moving: !!leaving,
    slideStyle: (slide, gap = 0) => {
      const place = places.get(slide) ?? 0;
      const was = before.current.get(ids[slide]);
      const still = dragging || (was !== undefined && Math.abs(place - was) > 1);
      const x = place * sign;
      return {
        transform: `translate3d(calc(${x * 100}% + ${x * gap + dx}px), 0, 0)`,
        transition: still ? "none" : `transform ${SLIDE_MS}ms ${SLIDE_EASE}`,
        willChange: "transform",
      };
    },
    dragHandlers: {
      onPointerDown: (e) => {
        if (e.button !== 0 || count < 2 || leaving) return;
        hand.current = { lastX: e.clientX, lastT: performance.now(), speed: 0, width: e.currentTarget.clientWidth || 1000, moved: false };
        setDrag({ x: e.clientX, dx: 0 });
      },
      onPointerMove: (e) => {
        if (!drag) return;
        // Let go where the banner could not see it.
        if (!(e.buttons & 1)) return setDrag(null);
        const h = hand.current;
        const next = e.clientX - drag.x;
        if (!h.moved && Math.abs(next) <= DRAG_PX) return;
        if (!h.moved) {
          h.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        const now = performance.now();
        if (now > h.lastT) h.speed = h.speed * 0.6 + ((e.clientX - h.lastX) / (now - h.lastT)) * 0.4;
        h.lastX = e.clientX;
        h.lastT = now;
        setDrag({ ...drag, dx: next });
      },
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      // The end of a drag is not a click on what lies under it.
      onClickCapture: (e) => {
        if (!hand.current.moved) return;
        hand.current.moved = false;
        e.stopPropagation();
        e.preventDefault();
      },
    },
  };
}

/** Lets a banner go on by itself every `ms`, while `on`. */
export function useRotation({ active, advance }: Banner, ms: number, on: boolean): void {
  const next = useRef(advance);
  next.current = advance;
  useEffect(() => {
    if (!on) return;
    const timer = window.setInterval(() => next.current(), ms);
    return () => window.clearInterval(timer);
  }, [active, ms, on]);
}

/** What the element around a banner needs to know whether somebody looks at it
 *  and whether the mouse is on it. */
export function useWatched() {
  const { ref, inSight } = useInSight();
  const [pointed, setPointed] = useState(false);
  return {
    around: { ref, onMouseEnter: () => setPointed(true), onMouseLeave: () => setPointed(false) },
    /** it may go on by itself */
    free: inSight && !pointed,
  };
}
