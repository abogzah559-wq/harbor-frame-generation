import { useEffect, useState, type RefObject } from "react";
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

/** What is loaded before it is on screen: a whole row below the last visible
 *  one (rows are at most 560 px high, with their title). */
export const AHEAD_PX = 900;

export function isNear(el: Element, margin = AHEAD_PX): boolean {
  const r = el.getBoundingClientRect();
  return (
    r.width + r.height > 0 &&
    r.bottom > -margin &&
    r.top < window.innerHeight + margin &&
    r.right > -margin &&
    r.left < window.innerWidth + margin
  );
}

/** Told a few per frame: a whole row that comes near would otherwise start
 *  everything its cards do in one go, and the page would stand still for it. */
const tell = turns(4);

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
export function whenNear(el: Element, cb: () => void, margin = AHEAD_PX): () => void {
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

/** True from the moment the element is near the screen. */
export function useNear(el: RefObject<Element | null>, margin = AHEAD_PX): boolean {
  const [is, setIs] = useState(false);
  useEffect(() => {
    if (is || !el.current) return;
    return whenNear(el.current, () => setIs(true), margin);
  }, [is, el, margin]);
  return is;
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
