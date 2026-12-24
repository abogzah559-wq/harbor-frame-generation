import { useCallback, useState, type RefObject } from "react";

/** A menu opens with its right edge on its button's. Where that would push it out of
 *  the window on the left, `right` moves it back in. */
export function useMenuSide(ref: RefObject<HTMLElement | null>, width: number) {
  const [right, setRight] = useState(0);
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const w = Math.min(width, window.innerWidth - 32);
    setRight(Math.min(0, el.getBoundingClientRect().right - w - 16));
  }, [ref, width]);
  return { right, measure };
}
