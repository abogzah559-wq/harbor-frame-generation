/** The distance from the window's right edge for a menu under a button: their
 *  right edges line up, unless the menu would then leave the window. */
export function menuRight(button: DOMRect, width: number, margin = 16): number {
  const widest = window.innerWidth - width - margin;
  return Math.max(margin, Math.min(window.innerWidth - button.right, widest));
}
