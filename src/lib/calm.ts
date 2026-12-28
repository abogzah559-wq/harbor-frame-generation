/**
 * Whether a page is rushing past. What can wait does so meanwhile: a better copy
 * of a picture that is there already, rows that are still far away. What comes into
 * sight next goes on, a little at a time, so that no frame of the movement is late.
 */
import { turns } from "./turns";

const rushing = new Set<object>();
const waiting = new Set<{ run: () => void; leave?: () => void }>();
/** One after another: what has gathered is not done in one frame. */
const inTurn = turns(3);

export const isRushing = (): boolean => rushing.size > 0;

/** Told by whoever moves something: a page (lib/smooth-wheel.ts), a row (components/row.tsx). */
export function setRushing(who: object, now: boolean): void {
  if (rushing.has(who) === now) return;
  if (now) return void rushing.add(who);
  rushing.delete(who);
  if (rushing.size > 0) return;
  const all = [...waiting];
  waiting.clear();
  for (const it of all) it.leave = inTurn(it.run);
}

/** Runs `run` now, or once the page slows down. Returns a way to take it back. */
export function whenCalm(run: () => void): () => void {
  if (!isRushing()) {
    run();
    return () => {};
  }
  const it: { run: () => void; leave?: () => void } = { run };
  waiting.add(it);
  return () => {
    waiting.delete(it);
    it.leave?.();
  };
}
