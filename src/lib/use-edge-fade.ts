import { useEffect, type RefObject } from "react";
import { hiddenEnds, isRtl } from "@/lib/scroll-dir";

/** A row that scrolls sideways fades out on the side where more of it waits. */
export function useEdgeFade(ref: RefObject<HTMLElement | null>, on: boolean, items: unknown, size = 40): void {
  useEffect(() => {
    const row = ref.current;
    if (!on || !row) return;
    const fade = () => {
      const { before, after } = hiddenEnds(row);
      const from = before ? `transparent, #000 ${size}px` : "#000 0";
      const to = after ? `#000 calc(100% - ${size}px), transparent` : "#000 100%";
      row.style.maskImage = before || after ? `linear-gradient(to ${isRtl(row) ? "left" : "right"}, ${from}, ${to})` : "";
    };
    fade();
    row.addEventListener("scroll", fade, { passive: true });
    window.addEventListener("resize", fade);
    return () => {
      row.removeEventListener("scroll", fade);
      window.removeEventListener("resize", fade);
    };
  }, [ref, on, items, size]);
}
