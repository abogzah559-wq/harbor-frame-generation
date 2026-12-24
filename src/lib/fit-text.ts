/**
 * Fits names into the room they have (components/fit-text.tsx).
 *
 * Every name on a page is measured together: all sizes are read first and all
 * changes written after, so a page of a hundred cards costs a few layouts and
 * not a hundred.
 */

export type Fit = {
  /** has the width, and the height of `lines` lines */
  box: HTMLElement;
  /** holds the text; its font size is what changes */
  text: HTMLElement;
  lines: number;
  /** the smallest size, as a share of the box's font size */
  min: number;
};

const STEP = 0.06;
/** No name gets smaller than this, whatever its share: it could not be read. */
const LEAST_PX = 12;
const all = new Set<Fit>();
const waiting = new Set<Fit>();
const widths = new WeakMap<HTMLElement, number>();
let queued = false;
let resizes: ResizeObserver | null = null;

/** The size to try after `size` was `ratio` times too large. */
export function nextSize(size: number, ratio: number, min: number): number {
  return Math.max(min, Math.floor(Math.min(size - 0.01, size / ratio) * 100) / 100);
}

/** The smallest share of `px` a name may take. */
export function leastSize(px: number, min: number): number {
  return Math.min(1, Math.max(min, LEAST_PX / px));
}

function tooLarge(f: Fit): { by: number } | null {
  const { box, text } = f;
  if (f.lines === 1) {
    const by = text.scrollWidth / Math.max(1, box.clientWidth);
    return by > 1.001 ? { by } : null;
  }
  // A single word wider than the box counts too: it cannot be wrapped.
  const word = text.scrollWidth / Math.max(1, box.clientWidth);
  const line = parseFloat(getComputedStyle(text).lineHeight) || text.offsetHeight;
  if (word > 1.001) return { by: word };
  return text.offsetHeight > line * (f.lines + 0.5) ? { by: 1 + STEP } : null;
}

function flush(): void {
  queued = false;
  // What is not laid out now (a page kept behind another, a row far away) waits
  // until it is: see comesBack.
  let turn = [...waiting].filter((f) => f.box.checkVisibility({ contentVisibilityAuto: true }) && f.box.clientWidth > 0);
  for (const f of turn) waiting.delete(f);
  for (const f of waiting) widths.delete(f.box);
  const sizes = new Map(turn.map((f) => [f, 1]));
  const least = new Map(turn.map((f) => [f, leastSize(parseFloat(getComputedStyle(f.box).fontSize), f.min)]));
  for (const f of turn) {
    f.text.style.fontSize = "";
    f.box.removeAttribute("data-cut");
  }
  for (let round = 0; turn.length > 0 && round < 12; round++) {
    const found = turn.map((f) => [f, tooLarge(f)] as const);
    turn = [];
    for (const [f, large] of found) {
      if (!large) continue;
      const size = sizes.get(f)!;
      const min = least.get(f)!;
      if (size <= min) {
        f.box.setAttribute("data-cut", "");
        continue;
      }
      const next = nextSize(size, large.by, min);
      sizes.set(f, next);
      f.text.style.fontSize = `${next}em`;
      turn.push(f);
    }
  }
  for (const f of sizes.keys()) widths.set(f.box, f.box.clientWidth);
}

export function measure(f: Fit): void {
  waiting.add(f);
  if (queued) return;
  queued = true;
  // After everything that is being drawn now is in place, and before it is painted.
  queueMicrotask(flush);
}

/** A row comes near the screen: the browser lays it out again, and does not say
 *  so to the observer when its boxes are as wide as before. */
function comesBack(): void {
  if (queued || waiting.size === 0) return;
  queued = true;
  requestAnimationFrame(flush);
}

/** The letters themselves changed: another font, or titles drawn out. */
export function measureAll(): void {
  all.forEach(measure);
}

export function watch(f: Fit): () => void {
  if (all.size === 0) void document.fonts?.ready.then(measureAll);
  all.add(f);
  resizes ??= new ResizeObserver((entries) => {
    const changed = entries.filter((e) => Math.abs((widths.get(e.target as HTMLElement) ?? -1) - e.target.clientWidth) > 0.5);
    if (changed.length === 0) return;
    const boxes = new Set(changed.map((e) => e.target));
    requestAnimationFrame(() => {
      for (const x of all) if (boxes.has(x.box)) measure(x);
    });
  });
  resizes.observe(f.box);
  // A box that is as wide as its text does not grow by itself after its text
  // was made smaller.
  if (all.size === 1) {
    window.addEventListener("resize", measureAll);
    document.addEventListener("contentvisibilityautostatechange", comesBack, true);
  }
  measure(f);
  return () => {
    all.delete(f);
    if (all.size === 0) {
      window.removeEventListener("resize", measureAll);
      document.removeEventListener("contentvisibilityautostatechange", comesBack, true);
    }
    waiting.delete(f);
    resizes?.unobserve(f.box);
  };
}
