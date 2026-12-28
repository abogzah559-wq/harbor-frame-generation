import { settlePage } from "./smooth-wheel";

/** How long End goes on: rows far down are measured only once they come near, and
 *  the page grows by it. */
const END_MS = 1500;
/** The end is reached once the page has not grown for this many frames. */
const STILL_FRAMES = 12;
/** The share of the page that one press of PageDown moves. */
const PAGE = 0.875;

const scrolls = (el: Element) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY);

/** The page in the middle of the window; none while something lies over it. */
function pageOnScreen(): HTMLElement | null {
  const page = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest("main");
  return page && scrolls(page) ? page : null;
}

/** What the browser itself would scroll from here. */
function ownScroller(from: Element): Element | null {
  for (let el: Element | null = from; el; el = el.parentElement) if (scrolls(el)) return el;
  return null;
}

function toEnd(page: HTMLElement): void {
  const until = performance.now() + END_MS;
  let height = 0;
  let still = 0;
  const stop = () => (still = STILL_FRAMES);
  const events = ["wheel", "pointerdown", "keydown"] as const;
  // The key that began it is on its way still.
  const armed = window.setTimeout(() => events.forEach((e) => window.addEventListener(e, stop, { once: true, capture: true })));
  const step = () => {
    if (still >= STILL_FRAMES || performance.now() > until || !page.isConnected) {
      window.clearTimeout(armed);
      events.forEach((e) => window.removeEventListener(e, stop, { capture: true }));
      return;
    }
    still = page.scrollHeight === height ? still + 1 : 0;
    height = page.scrollHeight;
    page.scrollTo({ top: height, behavior: "instant" });
    requestAnimationFrame(step);
  };
  step();
}

/** PageUp, PageDown, Home and End move the page that is on screen, also while
 *  nothing in it has the focus. Returns what takes the keys back. */
export function movePageByKeys(): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!["PageUp", "PageDown", "Home", "End"].includes(e.key)) return;
    const from = e.target instanceof Element ? e.target : document.body;
    if (from.closest("input, textarea, select, [contenteditable='true'], [role='listbox'], [role='menu'], [role='slider']")) return;
    settlePage();
    const page = pageOnScreen();
    if (!page) return;
    const inside = page.contains(from);
    if (inside && ownScroller(from) !== page) return;
    // The browser does the rest well by itself.
    if (inside && e.key !== "End") return;
    e.preventDefault();
    if (e.key === "End") toEnd(page);
    else if (e.key === "Home") page.scrollTo({ top: 0 });
    else page.scrollBy({ top: (e.key === "PageDown" ? PAGE : -PAGE) * page.clientHeight, behavior: "smooth" });
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
