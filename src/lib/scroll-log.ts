/**
 * How smooth scrolling is on this machine: one line in player-log.txt for every
 * time a page is scrolled, while the switch in the settings is on (Report a bug,
 * Player log). Off, nothing is measured and no frame is counted.
 */
import { diag } from "./diag-log";

const KEY = "harbor.scroll-log";
/** No movement for this long: that was one scroll. */
const OVER_MS = 220;
/** Shorter ones say nothing. */
const LEAST_FRAMES = 12;

export const isScrollLogOn = (): boolean => localStorage.getItem(KEY) === "1";

/** The refresh intervals of the screens there are, in Hz. */
const SCREENS = [50, 60, 75, 90, 100, 120, 144, 165, 180, 200, 240, 280, 300, 360, 480, 500];

/** What the times between the frames of one scroll say, in one line. */
export function summary(gaps: number[], tasks: number[], best: number): string {
  const all = [...gaps].sort((a, b) => a - b);
  const at = (part: number) => all[Math.min(all.length - 1, Math.floor(all.length * part))].toFixed(1);
  const hz = SCREENS.reduce((a, b) => (Math.abs(1000 / b - best) < Math.abs(1000 / a - best) ? b : a));
  const late = gaps.filter((g) => g > (1000 / hz) * 1.5).length;
  return [
    `${gaps.length} frames at ${hz} Hz (${(1000 / hz).toFixed(1)} ms each)`,
    `median ${at(0.5)}, p95 ${at(0.95)}, p99 ${at(0.99)}, longest ${all.at(-1)!.toFixed(1)} ms`,
    `late ${late} (${((late / gaps.length) * 100).toFixed(1)}%)`,
    tasks.length ? `page busy over 50 ms: ${tasks.length}, longest ${Math.max(...tasks)} ms` : "page never busy over 50 ms",
  ].join("; ");
}

let stop: (() => void) | null = null;

function start(): () => void {
  let frames: number[] = [];
  let tasks: number[] = [];
  let moved = 0;
  let from = 0;
  let el: Element | null = null;
  let raf = 0;
  /** The usual time between two frames in the smoothest scroll so far: the screen's own. */
  let best = Infinity;
  const place = () => (el ? Math.round(el.scrollTop || el.scrollLeft) : 0);
  const watch = new PerformanceObserver((list) => {
    if (raf) tasks.push(...list.getEntries().map((e) => Math.round(e.duration)));
  });
  watch.observe({ type: "longtask" });
  const end = () => {
    raf = 0;
    const times = frames.filter((t) => t <= moved);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    if (gaps.length >= LEAST_FRAMES) {
      best = Math.min(best, [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]);
      diag(`[scroll] ${Math.abs(place() - from)} px ${summary(gaps, tasks, best)}`);
    }
  };
  const tick = (now: number) => {
    frames.push(now);
    if (performance.now() - moved > OVER_MS) return end();
    raf = requestAnimationFrame(tick);
  };
  const onScroll = (e: Event) => {
    moved = performance.now();
    if (raf) return;
    el = e.target instanceof Element ? e.target : document.scrollingElement;
    from = place();
    frames = [];
    tasks = [];
    raf = requestAnimationFrame(tick);
  };
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  diag("[scroll] measuring is on");
  return () => {
    document.removeEventListener("scroll", onScroll, { capture: true });
    watch.disconnect();
    cancelAnimationFrame(raf);
    diag("[scroll] measuring is off");
  };
}

export function setScrollLog(on: boolean): void {
  if (on) localStorage.setItem(KEY, "1");
  else localStorage.removeItem(KEY);
  stop?.();
  stop = on ? start() : null;
}

export function installScrollLog(): void {
  if (isScrollLogOn()) stop = start();
}
