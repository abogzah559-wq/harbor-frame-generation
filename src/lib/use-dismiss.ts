import { useEffect, useRef, type RefObject } from "react";
import { useEscape } from "@/lib/use-escape";

/** A menu under its button: while it is open, a press beside it closes it, and so
 *  do Escape and the focus, once it moves on to something else. `ref` holds the button and the menu. */
export function useDismiss(open: boolean, ref: RefObject<HTMLElement | null>, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEscape(open, close, ref);
  useEffect(() => {
    if (!open) return;
    const onAway = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) latest.current();
    };
    window.addEventListener("pointerdown", onAway, true);
    window.addEventListener("focusin", onAway);
    return () => {
      window.removeEventListener("pointerdown", onAway, true);
      window.removeEventListener("focusin", onAway);
    };
  }, [open, ref]);
}
