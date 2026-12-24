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
const all = new Set<Fit>();
const waiting = new Set<Fit>();
const widths = new WeakMap<HTMLElement, number>();
let queued = false;
let resizes: ResizeObserver | null = null;

/** The size to try after `size` was `ratio` times too large. */
export function nextSize(size: number, ratio: number, min: number): number {
  return Math.max(min, Math.floor(Math.min(size - 0.01, size / ratio) * 100) / 100);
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
  let turn = [...waiting].filter((f) => all.has(f) && f.box.clientWidth > 0);
  waiting.clear();
  const sizes = new Map(turn.map((f) => [f, 1]));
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
      if (size <= f.min) {
        f.box.setAttribute("data-cut", "");
        continue;
      }
      const next = nextSize(size, large.by, f.min);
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
  measure(f);
  return () => {
    all.delete(f);
    waiting.delete(f);
    resizes?.unobserve(f.box);
  };
}
