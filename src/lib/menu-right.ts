/** The margin of the pages, as `--spacing-gutter` in index.css. */
const pageMargin = () => Math.min(72, Math.max(20, window.innerWidth * 0.032));

/** The distance from the window's right edge for a menu under a button: their
 *  right edges line up, unless the menu would then reach into the page's margin
 *  on the left. */
export function menuRight(button: DOMRect, width: number, margin = pageMargin()): number {
  const widest = window.innerWidth - width - margin;
  return Math.round(Math.max(margin, Math.min(window.innerWidth - button.right, widest)));
}
