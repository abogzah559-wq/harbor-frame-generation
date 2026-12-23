/** Runs `fn` when nothing else is going on, after `timeout` at the latest. */
export function whenIdle(fn: () => void, timeout = 2000): void {
  if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout });
  else setTimeout(fn, 200); // WebKit
}
