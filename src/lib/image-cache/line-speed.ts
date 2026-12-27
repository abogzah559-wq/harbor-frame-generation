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

const read = (): number | null => {
  const kept = typeof localStorage === "undefined" ? null : Number(localStorage.getItem(KEY));
  return kept || null;
};

let perMs: number | null | undefined;
let arriving = 0;
let since = 0;
let bytes = 0;
let busyMs = 0;

/** Until something is known the line may be slow. */
export function slowLine(): boolean {
  if (perMs === undefined) perMs = read();
  return perMs == null || perMs < SLOW;
}

/** The first bytes of an answer are here: from now on it is the line that takes its
 *  time and not the host. Answers that arrive together share the line. */
export function arrives(now = performance.now()): { got: (size: number) => void; over: (now?: number) => void } {
  if (arriving++ === 0) since = now;
  let on = true;
  return {
    got: (size) => void (bytes += size),
    over: (now = performance.now()) => {
      if (!on) return;
      on = false;
      if (--arriving > 0) return;
      busyMs += now - since;
      if (bytes < ENOUGH) return;
      const measured = bytes / Math.max(busyMs, 1);
      bytes = busyMs = 0;
      if (perMs === undefined) perMs = read();
      // What was known counts for half: one file from a busy host says little.
      perMs = perMs == null ? measured : (perMs + measured) / 2;
      try {
        localStorage.setItem(KEY, String(Math.round(perMs)));
      } catch {
        /* measured again after the next start */
      }
    },
  };
}

/** For tests. */
export function forgetLine(): void {
  perMs = undefined;
  arriving = since = bytes = busyMs = 0;
}
