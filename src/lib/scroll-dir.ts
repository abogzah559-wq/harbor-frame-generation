import type { WheelEvent } from "react";

// A row that reads from the right begins at the right, and the browser then counts its scrollLeft
// from 0 down. These count from where the row begins, whichever side that is.

export const isRtl = (el: Element) => getComputedStyle(el).direction === "rtl";

const sign = (el: Element) => (isRtl(el) ? -1 : 1);

/** How far the row can be scrolled. */
export const scrollRoom = (el: Element) => Math.max(0, el.scrollWidth - el.clientWidth);

/** How far it has been scrolled from its beginning. */
export const scrolled = (el: Element) => sign(el) * el.scrollLeft;

export function setScrolled(el: Element, px: number) {
  el.scrollLeft = sign(el) * px;
}

/** Scrolls on by `px`, or back when it is negative. */
export function scrollOn(el: Element, px: number) {
  el.scrollBy({ left: sign(el) * px, behavior: "smooth" });
}

/** Whether something is hidden before what is shown, and after it. */
export function hiddenEnds(el: Element, slack = 4) {
  const at = scrolled(el);
  return { before: at > slack, after: at < scrollRoom(el) - slack };
}

/** For a row's `onWheel`: the wheel moves it sideways. */
export function wheelSideways(e: WheelEvent<HTMLElement>): void {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) setScrolled(e.currentTarget, scrolled(e.currentTarget) + e.deltaY);
}
