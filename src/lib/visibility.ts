import { createContext, useContext, useEffect, useState, type RefObject } from "react";
import { isRushing } from "./calm";
import { turns } from "./turns";

type Callback = (visible: boolean) => void;

const subs = new WeakMap<Element, Callback>();
let observer: IntersectionObserver | null = null;

function ensureObserver(): IntersectionObserver {
  if (observer) return observer;
  observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const cb = subs.get(e.target);
        if (cb) cb(e.isIntersecting);
      }
    },
    { rootMargin: "100px" },
  );
  return observer;
}

export function observe(el: Element, cb: Callback): () => void {
  const o = ensureObserver();
  subs.set(el, cb);
  o.observe(el);
  return () => {
    o.unobserve(el);
    subs.delete(el);
  };
}

/** What is loaded before it is on screen: two screens of the page, so that a turn of
 *  the wheel comes to pictures that are there. What is on the screen goes first
 *  (lib/image-cache/line.ts). In hundreds, for the observers to be shared. */
const aheadPx = () => Math.max(900, 2 * screenPx());
const screenPx = () => Math.ceil(window.innerHeight / 100) * 100;

/** Whether an element is in a part of the page that is far from the screen and
 *  not drawn (.harbor-far). Nothing in there is to be measured: it would be laid
 *  out for that, and what comes in with an animation would start it, never hear
 *  that it is over and have the whole page drawn again and again. */
export function isFar(el: Element): boolean {
  const part = el.parentElement?.closest(".harbor-far");
  return !!part && !isNear(part);
}

export function isNear(el: Element, margin = aheadPx()): boolean {
  if (isFar(el)) return false;
  const r = el.getBoundingClientRect();
  if (r.width > 0) widths.set(el, r.width);
  return (
    r.width + r.height > 0 &&
    r.bottom > -margin &&
    r.top < window.innerHeight + margin &&
    r.right > -margin &&
    r.left < window.innerWidth + margin
  );
}

/** How wide an element was when it was last measured here: whoever wants to know
 *  later does not have it laid out again. */
const widths = new WeakMap<Element, number>();
export const widthSeen = (el: Element | null | undefined): number | undefined => (el ? widths.get(el) : undefined);

/** 0: on the screen. 1: within a screen of it. 2: farther. */
export type Distance = 0 | 1 | 2;
const watched = new Map<Element, Set<{ at: Distance; tell: () => void }>>();
let sight: IntersectionObserver[] | null = null;

/** Follows how far an element is from the screen, without measuring it again.
 *  `came`: called when it has come closer. */
export function watchSight(el: Element, came: () => void): { distance: () => Distance; stop: () => void } {
  const it = { at: (isNear(el, 0) ? 0 : isNear(el, screenPx()) ? 1 : 2) as Distance, tell: came };
  sight ??= ([0, 1] as const).map(
    (ring) =>
      new IntersectionObserver((entries) => {
        for (const e of entries) {
          for (const w of watched.get(e.target) ?? []) {
            const was = w.at;
            w.at = e.isIntersecting ? (Math.min(w.at, ring) as Distance) : (Math.max(w.at, ring + 1) as Distance);
            if (w.at < was) w.tell();
          }
        }
      }, ahead(ring * screenPx())),
  );
  const all = watched.get(el) ?? new Set();
  watched.set(el, all.add(it));
  for (const io of sight) io.observe(el);
  return {
    distance: () => it.at,
    stop: () => {
      all.delete(it);
      if (all.size > 0 || watched.get(el) !== all) return;
      watched.delete(el);
      for (const io of sight ?? []) io.unobserve(el);
    },
  };
}

/** Told a few per frame: a whole row that comes near would otherwise start
 *  everything its cards do in one go, and the page would stand still for it. */
const tell = turns(() => (isRushing() ? 1 : 4));

/** For an observer that is to say so `margin` pixels before something is in
 *  sight. `scrollMargin` makes that count inside scrolling areas too; without
 *  it an element in one is only noticed when it is already in view. */
export function ahead(margin: number): IntersectionObserverInit {
  return { rootMargin: `${margin}px`, scrollMargin: `${margin}px` } as IntersectionObserverInit;
}

type Near = { io: IntersectionObserver; waiting: Map<Element, Set<() => void>> };
const near = new Map<number, Near>();

function nearObserver(margin: number): Near {
  const known = near.get(margin);
  if (known) return known;
  const waiting: Near["waiting"] = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      if (e.boundingClientRect.width > 0) widths.set(e.target, e.boundingClientRect.width);
      const calls = waiting.get(e.target);
      waiting.delete(e.target);
      io.unobserve(e.target);
      if (calls) tell(() => calls.forEach((call) => call()));
    }
  }, ahead(margin));
  const made = { io, waiting };
  near.set(margin, made);
  return made;
}

/** Calls back once, when the element comes within `margin` pixels of the
 *  screen: at once when it is there already. */
export function whenNear(el: Element, cb: () => void, margin = aheadPx()): () => void {
  if (typeof IntersectionObserver === "undefined" || isNear(el, margin)) {
    cb();
    return () => {};
  }
  const { io, waiting } = nearObserver(margin);
  const calls = waiting.get(el) ?? new Set();
  calls.add(cb);
  waiting.set(el, calls);
  io.observe(el);
  return () => {
    calls.delete(cb);
    if (calls.size > 0 || waiting.get(el) !== calls) return;
    waiting.delete(el);
    io.unobserve(el);
  };
}

/** The row that the cards in it are near with: it is watched for all of them. */
export const NearWith = createContext<RefObject<Element | null> | null>(null);

/** True from the moment the element is near the screen. `known`: its parent has
 *  found that out already, and it is not watched a second time. */
export function useNear(el: RefObject<Element | null>, known?: boolean): boolean {
  const [is, setIs] = useState(false);
  const row = useContext(NearWith);
  const watch = !is && known === undefined;
  useEffect(() => {
    if (!watch || !el.current) return;
    return whenNear(row?.current ?? el.current, () => {
      const width = row && el.current?.getBoundingClientRect().width;
      if (width) widths.set(el.current!, width);
      setIs(true);
    });
  }, [watch, el, row]);
  return known ?? is;
}

export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(
    typeof document === "undefined" ? true : !document.hidden,
  );
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return visible;
}

/** Whether an element is on a screen somebody looks at. Its `ref` goes on it. */
export function useInSight(): { ref: (el: Element | null) => void; inSight: boolean } {
  const [el, ref] = useState<Element | null>(null);
  const [on, setOn] = useState(true);
  const page = usePageVisible();
  useEffect(() => (el ? observe(el, setOn) : undefined), [el]);
  return { ref, inSight: on && page };
}
