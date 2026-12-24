/** How many cards a row shows at once, how wide they are and how far apart. */

/** "wide" and "tall" are pictures with nothing written under them. */
export type RowShape = "portrait" | "person" | "landscape" | "service" | "rank" | "tile" | "wide" | "tall";

export type RowLayout = { count: number; cell: number; gap: number };

/** The least width of a poster on a page, before the user's own size for them. */
export const POSTER_BASE = 144;
/** The same in a grid that fills a page. */
export const POSTER_GRID_BASE = 135;

const GAP = 20;
/** Posters are nine tenths as wide as the other cards of a row that long; the
 *  room this leaves is for one more of them and for the gaps to give way. */
const POSTER = 0.9;
const POSTER_GAP = 18;
const NARROWEST_GAP = 12;
const WIDEST_GAP = 24;

/** Cards grow with the row: seven posters in a small window, nine at 1920, ten at 2560. */
function growth(width: number, shape: RowShape): number {
  const grown = Math.min(1.6, 0.95 + width / 4000);
  return shape === "portrait" || shape === "person" || shape === "tall" ? grown : 1 + (grown - 1) * 0.8;
}

/** `base`: how wide a card is at least, in a row of ordinary length. The cards
 *  and their gaps always fill the row to both of its ends. */
export function rowLayout(width: number, base: number, shape: RowShape): RowLayout {
  const least = Math.round(base * growth(width, shape));
  const count = Math.max(1, Math.floor((width + GAP) / (least + GAP)));
  const cell = (width - (count - 1) * GAP) / count;
  if (shape !== "portrait") return { count, cell, gap: GAP };
  const wanted = cell * POSTER;
  const more = Math.max(1, Math.round((width + POSTER_GAP) / (wanted + POSTER_GAP)));
  if (more === 1) return { count: 1, cell: Math.min(width, wanted), gap: POSTER_GAP };
  const exact = (width - more * wanted) / (more - 1);
  const gap = Math.min(WIDEST_GAP, Math.max(NARROWEST_GAP, exact));
  return { count: more, cell: (width - (more - 1) * gap) / more, gap };
}

/** The part of a page between its margins (--spacing-gutter), before anything is measured. */
export function pageWidth(): number {
  return window.innerWidth - 2 * Math.min(72, Math.max(20, window.innerWidth * 0.032));
}
