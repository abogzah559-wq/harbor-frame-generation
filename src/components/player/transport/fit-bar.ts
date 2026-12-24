/** For the row of a player bar, as its `ref`. A layout of the viewer's own can put
 *  more on the bar than its width holds. The bar then gets `data-fit="narrow"` and,
 *  where narrow buttons are not enough, `data-fit="lines"`: a second line above the
 *  first. Measured again only when the bar or a part of it changes its size. */
export function fitBar(row: HTMLElement | null): (() => void) | undefined {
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
  let frame = 0;
  const sizes = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  });
  for (const el of [row, ...row.children]) sizes.observe(el);
  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
  };
}

/** The default bar's row of buttons and its three parts, for the player and for
 *  the layout editor. The icons sit in 48px buttons: pulled out by the empty rim,
 *  the first and the last one end exactly under the times above them. */
export const barRow = (mid: boolean) =>
  `group/bar -mx-[13px] grid grid-cols-[1fr_auto_1fr] items-center data-[fit=lines]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] data-[fit=narrow]:[--bar-button:2rem] ${
    // Narrower buttons keep play in the middle when all of them are there.
    mid ? "gap-1.5 [--bar-button:clamp(37px,3.9vw,3rem)]" : "gap-4"
  }`;
export const barStart = "flex items-center gap-2 justify-self-start group-data-[fit=lines]/bar:flex-wrap-reverse";
export const barMiddle = (mid: boolean) =>
  `flex items-center justify-center group-data-[fit=lines]/bar:flex-wrap-reverse ${mid ? "gap-0.5" : "gap-1.5"}`;
export const barEnd = (mid: boolean) =>
  `flex items-center justify-end justify-self-end group-data-[fit=lines]/bar:flex-wrap-reverse ${mid ? "mr-[calc((3rem-var(--bar-button))/2)]" : "gap-1.5"}`;
export const stremioBarRow =
  "-mx-[13px] flex items-center gap-1 data-[fit=lines]:flex-wrap-reverse data-[fit=narrow]:[--bar-button:2.25rem] xl:gap-3";
