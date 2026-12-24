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
