/**
 * Whether pictures take long to arrive here. Measured while they do, and kept: the
 * next start knows it from the first picture on.
 */
const KEY = "harbor.line-speed.v1";
/** Less than this many bytes in a millisecond (5.6 Mbps) and a page of posters takes
 *  longer than it takes to look at it. */
const SLOW = 700;
/** So many bytes say something about the line. */
const ENOUGH = 100 * 1024;
/** Or so many pictures: when they were whole as soon as they began, they are small or
 *  their host is far, and it is not the line that keeps us waiting. */
const MANY = 3;
/** Two pictures on a slow line are not this far apart, or on one that is not. */
const REST_SLOW_MS = 400;
const REST_MS = 150;
/** The same while some come whose bytes are only seen once all of them are here. */
const REST_UNSEEN_MS = 2500;
/** Kept in place of a speed: nothing took long to come once it began. */
const QUICK = "quick";

const read = (): number | null => {
  const kept = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
  quick = kept === QUICK;
  return Number(kept) || null;
};
const keep = (what: string) => {
  try {
    localStorage.setItem(KEY, what);
  } catch {
    /* measured again after the next start */
  }
};

let perMs: number | null | undefined;
let arriving = 0;
let since = 0;
/** Until when the time is counted: what comes at the same time shares it. */
let counted = -Infinity;
let bytes = 0;
let busyMs = 0;
let came = 0;
/** Not measured yet, but nothing took long to come once it began. */
let quick = false;
let underway = 0;
let hidden = 0;
let movedAt = -Infinity;

/** A picture was asked for; call the answer when it is over. `seen`: its bytes are
 *  reported by `arrives` as they come. */
export function asks(seen: boolean, now = performance.now()): (now?: number) => void {
  if (underway++ === 0) movedAt = now;
  if (!seen) hidden++;
  return (now = performance.now()) => {
    underway--;
    if (!seen) hidden--;
    movedAt = now;
  };
}

/** Whether everything asked for keeps us waiting for its first bytes: the host is far or
 *  slow then, not the line, and more can be asked for without taking anything away. */
export function resting(now = performance.now()): boolean {
  if (underway === 0) return false;
  if (!slowLine()) return now - movedAt > REST_MS;
  return now - movedAt > (hidden > 0 && perMs != null ? REST_UNSEEN_MS : REST_SLOW_MS);
}

/** Until something is known the line may be slow. */
export function slowLine(): boolean {
  if (perMs === undefined) perMs = read();
  return perMs == null ? !quick : perMs < SLOW;
}

/** The first bytes of an answer are here: from now on it is the line that takes its
 *  time and not the host. Answers that arrive together share the line. */
export function arrives(now = performance.now()): { got: (size: number) => void; over: (now?: number) => void } {
  if (arriving++ === 0) since = now;
  movedAt = now;
  let on = true;
  return {
    got: (size) => {
      bytes += size;
      movedAt = performance.now();
    },
    over: (now = performance.now()) => {
      if (!on) return;
      on = false;
      came++;
      if (--arriving === 0) weigh(since, now, hidden);
    },
  };
}

/** A picture of `size` bytes is here in one piece, that took `ms` from its first byte on. */
export function arrived(size: number, ms: number, now = performance.now()): void {
  bytes += size;
  came++;
  movedAt = now;
  // It shares the line with those that are seen coming: they are weighed together.
  if (arriving > 0) since = Math.min(since, now - ms);
  else weigh(now - ms, now, hidden - 1);
}

/** The line was busy from `from` to `to`, and `others` that are not seen coming still share it. */
function weigh(from: number, to: number, others: number): void {
  busyMs += Math.max(0, to - Math.max(from, counted));
  counted = to;
  if (perMs === undefined) perMs = read();
  if (bytes < ENOUGH) {
    if (perMs != null) return;
    const now = busyMs < came && (quick || came >= MANY);
    if (now !== quick) keep(now ? QUICK : "");
    quick = now;
    return;
  }
  // The others have used it too, and end almost together: the first would have all the time,
  // and the last one all the speed.
  if (others > 0) return;
  const measured = bytes / Math.max(busyMs, 1);
  bytes = busyMs = came = 0;
  // What was known counts for half: one file from a busy host says little.
  perMs = perMs == null ? measured : (perMs + measured) / 2;
  keep(String(Math.round(perMs)));
}

/** For tests. */
export function forgetLine(): void {
  perMs = undefined;
  arriving = since = bytes = busyMs = came = underway = hidden = 0;
  quick = false;
  movedAt = counted = -Infinity;
}
