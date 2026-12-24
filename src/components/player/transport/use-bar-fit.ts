import { useLayoutEffect, type RefObject } from "react";

/** A layout of the viewer's own can put more on the bar than its width holds. The
 *  bar then gets `data-fit="narrow"` and, where narrow buttons are not enough,
 *  `data-fit="lines"`: a second line above the first. */
export function useBarFit(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    const right = (el: Element) => el.getBoundingClientRect().right;
    const fit = () => {
      delete row.dataset.fit;
      for (const step of ["narrow", "lines"]) {
        if (right(row.lastElementChild!) <= right(row) + 1) return;
        row.dataset.fit = step;
      }
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  });
}
