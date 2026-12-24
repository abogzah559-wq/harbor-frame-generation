import { useEffect, useState } from "react";

const MOVED = 40;

/** Whether an element is what the whole page scrolls in, not a row on it or a panel over it. */
const isPage = (el: Element): el is HTMLElement => el.tagName === "MAIN" && el.clientHeight > window.innerHeight * 0.6 && el.clientWidth > window.innerWidth * 0.6;

/** Under the window's top bar: a light shade over the picture at the top of a
 *  page, and a solid bar once the page has moved under it. */
export function TopShade({ page, plain }: { page: string; plain?: boolean }) {
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    const onScroll = (e: Event) => {
      if (e.target instanceof Element && isPage(e.target)) setMoved(e.target.scrollTop > MOVED);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, true);
  }, []);

  // Another page came to the front, at the place where the viewer left it. Asked
  // again once it has faded in: a very quick scroll can come before the first look.
  useEffect(() => {
    const look = () => {
      const front = [...document.querySelectorAll("main")].filter((m) => isPage(m) && m.checkVisibility({ visibilityProperty: true })).at(-1);
      setMoved(!!front && front.scrollTop > MOVED);
    };
    const frame = requestAnimationFrame(look);
    const settled = window.setTimeout(look, 400);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settled);
    };
  }, [page]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-30 h-20">
      {/* gone once the bar is solid: it would dim what stays in place under the bar */}
      <div className={`harbor-scrim-top h-28 transition-opacity duration-200 ${moved && !plain ? "opacity-0" : ""}`} />
      {!plain && (
        <div className={`absolute inset-0 border-b border-edge-soft bg-canvas transition-opacity duration-200 ${moved ? "opacity-100" : "opacity-0"}`} />
      )}
    </div>
  );
}
