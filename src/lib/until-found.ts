import { useEffect, useRef, useState, type RefObject } from "react";
import { isNear } from "@/lib/visibility";

/** Seconds between the questions; the last pause repeats while the element is in view. */
const PAUSES_S = [2, 5, 10, 20, 40, 80];

/**
 * Asks for something an element shows until there is an answer. A question that
 * fails is asked again for as long as the element is near the screen, so
 * nothing stays empty because the network was away for a moment.
 */
export function useUntilFound<T>({
  id,
  known,
  ask,
  el,
  active,
}: {
  /** another id is another question */
  id: string;
  /** the answer, when it is here already */
  known: () => T | null;
  /** null, or a rejection: not known now */
  ask: () => Promise<T | null>;
  el: RefObject<Element | null>;
  active: boolean;
}): { found: T | null; /** the first question had no answer */ failed: boolean } {
  const [state, setState] = useState<{ id: string; found: T | null; failed: boolean }>(() => ({ id, found: known(), failed: false }));
  const now = state.id === id ? state : { id, found: known(), failed: false };
  const latest = useRef({ ask, known });
  latest.current = { ask, known };
  const here = now.found != null;
  useEffect(() => {
    if (!active || here) return;
    let alive = true;
    let timer = 0;
    let round = 0;
    const run = async () => {
      const found = latest.current.known() ?? (await latest.current.ask().catch(() => null));
      if (!alive) return;
      if (found != null) return setState({ id, found, failed: false });
      if (round === 0) setState({ id, found: null, failed: true });
      later();
    };
    const later = () => {
      timer = window.setTimeout(() => {
        if (document.visibilityState !== "visible" || !el.current || !isNear(el.current)) return later();
        round++;
        void run();
      }, PAUSES_S[Math.min(round, PAUSES_S.length - 1)] * 1000);
    };
    void run();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [id, active, here, el]);
  return now;
}
