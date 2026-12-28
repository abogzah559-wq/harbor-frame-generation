/**
 * Smooth mouse-wheel scrolling for every scrollable page.
 *
 * A mouse wheel moves a page in fixed jumps (about 100 px per notch), which
 * looks like stutter on a fast screen. Here each notch moves a target and the
 * page follows it like a weight on a well damped spring: it gathers speed, and
 * comes to rest slowly without ever going past. The way is worked out from the
 * time that has passed, so it is the same at 60, 144 and 240 Hz. Touchpads
 * already send small, continuous steps and are left alone, but for a page that is
 * gliding, whose way they lengthen. Text fields, zoom (Ctrl + wheel) and sideways
 * scrolling are left alone too.
 *
 * On a screen of 240 Hz a frame has 4 ms. A frame of the movement therefore only
 * writes where the page is: nothing in it asks the page anything, which would lay it out.
 */
import { setRushing } from "./calm";

/** Stiffness of the spring, per second: 99% of the way takes 0.55 s. */
const PULL = 11;
/** The part of a notch's speed that is there at once, so the page answers
 *  in the first frame. */
const KICK = 0.2;
/** After a hitch the page goes on from where it is instead of leaping ahead. */
const LONGEST_FRAME_MS = 50;

export type Motion = { at: number; speed: number; target: number };

/** Where the page is after `ms`. Speeds are in pixels per second. */
export function follow(m: Motion, ms: number): Motion {
  const t = ms / 1000;
  const from = m.at - m.target;
  const b = m.speed + PULL * from;
  const fade = Math.exp(-PULL * t);
  return { target: m.target, at: m.target + (from + b * t) * fade, speed: (b - PULL * (from + b * t)) * fade };
}

/** One more notch of `dy` pixels. */
export function push(m: Motion, dy: number): Motion {
  return { at: m.at, target: m.target + dy, speed: m.speed + dy * PULL * KICK };
}

/** Pixels per second from which on a page counts as rushing past, and below which it no
 *  longer does. */
const RUSH = 1100;
const CALM = 450;
/** The same for the mouse to leave the cards alone. */
const COVER = 200;
const UNCOVER = 110;

const atRest = (m: Motion) => Math.abs(m.target - m.at) < 0.5 && Math.abs(m.speed) < 20;

/** `limit` is measured when the wheel turns and not in every frame. */
type Glide = { motion: Motion; limit: number; raf: number; time: number; behavior: string };

const glides = new WeakMap<HTMLElement, Glide>();
const PAGE = {};
/** The page that moved last. */
let latest: HTMLElement | null = null;

/** Lies over everything while a page glides: otherwise every card that passes under the
 *  mouse comes forward and goes back again, and each time the page is drawn anew. */
let shield: HTMLElement | null = null;
const shielded = (): boolean => !!shield && shield.style.display !== "none";
/** Where the wheel turned last. A mouse that has left it is on its way to something, which
 *  answers to it then as always. */
const wheelAt = { x: 0, y: 0, left: false };
const LEFT_PX = 24;

function cover(on: boolean): void {
  if (on === shielded()) return;
  if (!shield) {
    shield = document.createElement("div");
    shield.style.cssText = "position:fixed;inset:0;z-index:2147483647";
    shield.addEventListener("pointerdown", takeHold);
    shield.addEventListener("pointermove", (e) => {
      if (Math.hypot(e.clientX - wheelAt.x, e.clientY - wheelAt.y) < LEFT_PX) return;
      wheelAt.left = true;
      cover(false);
    });
    document.body.append(shield);
  }
  shield.style.display = on ? "" : "none";
}

const swallow = (e: MouseEvent): void => {
  if (e.isTrusted && e.target === document.body) e.stopImmediatePropagation();
};

const FOCUSABLE = "a[href], button, input, textarea, select, summary, [tabindex], [contenteditable='true']";

/** Who presses on a page that is still gliding stops it, and means what is there: it gets
 *  the focus, and the click when the button is let go on it. */
function takeHold(e: PointerEvent): void {
  settlePage();
  // A finger's click goes to what is under it when it leaves, without the shield.
  if (e.button !== 0 || e.pointerType === "touch") return;
  const meant = document.elementFromPoint(e.clientX, e.clientY);
  let focused = false;
  const focus = () => {
    if (!focused) meant?.closest<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
    focused = true;
  };
  // After the browser has done what it does for a press on the shield.
  setTimeout(focus);
  const over = new AbortController();
  const letGo = (up: PointerEvent) => {
    over.abort();
    // Pressed on the shield and let go on the page, it is a click on neither.
    window.addEventListener("click", swallow, true);
    setTimeout(() => window.removeEventListener("click", swallow, true));
    let both = document.elementFromPoint(up.clientX, up.clientY);
    while (both && !both.contains(meant)) both = both.parentElement;
    // What the click does comes after the focus, and may move it.
    focus();
    // As the browser does it: to what both have in common, an icon in a button too, and
    // nothing in a button that is off.
    if (meant && both && both !== document.body && both !== document.documentElement && !both.closest(":disabled"))
      both.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window, detail: 1, clientX: up.clientX, clientY: up.clientY, screenX: up.screenX, screenY: up.screenY }));
  };
  window.addEventListener("pointerup", letGo, { signal: over.signal });
  window.addEventListener("pointercancel", () => over.abort(), { signal: over.signal });
}

/** The page that glides stands still where it is, and nothing lies over it. */
export function settlePage(): void {
  const g = latest && glides.get(latest);
  if (latest && g?.raf) rest(latest, g);
  cover(false);
}

function scrollableY(el: HTMLElement, dy: number): boolean {
  const style = getComputedStyle(el);
  if (style.overflowY !== "auto" && style.overflowY !== "scroll") return false;
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  return dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0;
}

function findScroller(start: EventTarget | null, dy: number): HTMLElement | null {
  let el = start instanceof Element ? start : null;
  while (el && el !== document.documentElement) {
    if (el instanceof HTMLElement) {
      if (el.closest("input, textarea, select, [contenteditable='true'], [data-native-scroll]")) return null;
      if (scrollableY(el, dy)) return el;
    }
    el = el.parentElement;
  }
  return null;
}

function rest(el: HTMLElement, g: Glide): void {
  cancelAnimationFrame(g.raf);
  g.raf = 0;
  el.style.scrollBehavior = g.behavior;
  if (el !== latest) return;
  setRushing(PAGE, false);
  cover(false);
}

/** The page has moved. By more than it was told to: by someone else. */
function onScroll(e: Event): void {
  const el = e.target as HTMLElement;
  const g = glides.get(el);
  if (!g?.raf) return;
  const moved = el.scrollTop - g.motion.at;
  if (Math.abs(moved) <= 2) return;
  const limit = el.scrollHeight - el.clientHeight;
  // The scrollbar, a key, the app: it is theirs.
  if (limit === g.limit) return rest(el, g);
  // Something above came or went and the browser kept the view in place.
  g.limit = limit;
  g.motion = { at: g.motion.at + moved, speed: g.motion.speed, target: Math.max(0, Math.min(limit, g.motion.target + moved)) };
}

function step(el: HTMLElement, g: Glide): void {
  g.raf = requestAnimationFrame((now) => {
    const passed = Math.min(LONGEST_FRAME_MS, Math.max(0, now - g.time));
    g.time = now;
    g.motion = follow(g.motion, passed);
    const done = atRest(g.motion);
    if (done) g.motion.at = g.motion.target;
    el.scrollTop = g.motion.at;
    if (done) return rest(el, g);
    const speed = Math.abs(g.motion.speed);
    if (speed > RUSH || speed < CALM) setRushing(PAGE, speed > RUSH);
    if (speed > COVER || speed < UNCOVER) cover(speed > COVER && !wheelAt.left);
    step(el, g);
  });
}

function onWheel(e: WheelEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    // Sideways: that is for the row under the mouse. The browser goes on sending what
    // began on the shield to the shield, also once that is away.
    if (e.target !== shield) return;
    settlePage();
    const row = document.elementFromPoint(e.clientX, e.clientY);
    if (row && !row.dispatchEvent(new WheelEvent("wheel", e))) e.preventDefault();
    return;
  }
  // lines (some mice) to pixels; touchpads send small pixel steps: leave them
  const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * 600 : e.deltaY;
  const gliding = !!latest && !!glides.get(latest)?.raf && (e.target === shield || latest.contains(e.target as Node));
  if (e.deltaMode === 0 && Math.abs(dy) < 40 && !gliding) return;
  Object.assign(wheelAt, { x: e.clientX, y: e.clientY, left: false });
  const el = findScroller(e.target === shield ? latest : e.target, dy);
  if (!el) return;
  e.preventDefault();
  latest = el;
  let g = glides.get(el);
  if (!g?.raf) {
    // CSS smooth scrolling would fight the per-frame steps: off while gliding
    const at = el.scrollTop;
    g = { motion: { at, speed: 0, target: at }, limit: 0, raf: 0, time: performance.now(), behavior: el.style.scrollBehavior };
    el.style.scrollBehavior = "auto";
    glides.set(el, g);
  }
  g.limit = el.scrollHeight - el.clientHeight;
  const next = push(g.motion, dy);
  g.motion = { ...next, target: Math.max(0, Math.min(g.limit, next.target)) };
  if (!g.raf) step(el, g);
}

let installed = false;

export function installSmoothWheel(): void {
  if (installed || typeof window === "undefined") return;
  // No prefers-reduced-motion check: Windows reports "reduce" whenever its
  // own animations are switched off (common on gaming PCs), which left the
  // wheel jumping in raw steps. Gliding is what the user asked for.
  installed = true;
  window.addEventListener("wheel", onWheel, { passive: false, capture: true });
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
}
