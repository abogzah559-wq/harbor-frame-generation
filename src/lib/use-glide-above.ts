import { useCallback, useRef } from "react";

const GLIDE = { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };

/** For a text whose foot stays in place while it grows or shrinks, as the story
 *  over the buttons of a banner: what stands above it glides to its new place
 *  instead of jumping there. */
export function useGlideAbove(): (el: HTMLElement | null) => void {
  const watching = useRef<ResizeObserver | null>(null);
  return useCallback((el) => {
    watching.current?.disconnect();
    watching.current = null;
    if (!el) return;
    let { width, height } = el.getBoundingClientRect();
    watching.current = new ResizeObserver(() => {
      const now = el.getBoundingClientRect();
      const moved = now.height - height;
      const sameWidth = Math.abs(now.width - width) < 1;
      ({ width, height } = now);
      // The window or a column changed: everything moves then.
      if (!sameWidth || Math.abs(moved) < 1) return;
      for (let above = el.previousElementSibling; above; above = above.previousElementSibling)
        above.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], GLIDE);
    });
    watching.current.observe(el);
  }, []);
}
