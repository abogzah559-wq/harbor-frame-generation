/** The size of the interface that suits this screen: the layout is drawn for
 *  about 1750 points across, and a wider screen makes it bigger, not emptier.
 *  Windows' own scaling is already in `screen.width`. */
export function screenScale(width = globalThis.screen?.width ?? 0, height = globalThis.screen?.height ?? 0): number {
  const fit = Math.min(width / 1745, height / 980);
  return Math.max(1, Math.min(1.6, Math.round(fit * 20) / 20));
}
