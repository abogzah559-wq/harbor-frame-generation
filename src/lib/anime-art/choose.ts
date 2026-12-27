/**
 * Which of the pictures found for a title is its picture. Nothing here asks
 * the network, so that the choice can be tested by itself.
 */
import type { Size } from "@/lib/image-cache/picture-size";

export type Found = Size & {
  url: string;
  /** the same picture at the width a card draws it */
  card?: string;
  /** its source says that nothing is written on it */
  plain?: boolean;
};

export type Slot = {
  /** Narrower than this it is not sharp where it is drawn. */
  least: number;
  /** More than this cannot be seen on any screen: the source's order decides then. */
  enough: number;
  /** Pixels across that are left of a picture in the shape it is drawn in. */
  across: (p: Size) => number;
};

/** The widest card, 190 px at the largest size and Windows' 150 %. Above that, on a
 *  small 4K screen, it is up to 540. */
export const CARD_PIXELS = 435;

/** A backdrop that is narrower than a sharp one but has this many pixels across is
 *  drawn at its own size, on one side of its place. */
export const PART_PIXELS = 1280;

/** "card" is the poster of a card that is too small for it in the copy of its list. */
export type Kind = "poster" | "backdrop" | "card";

// The few that lie on their side are cropped to a third of themselves.
const upright = (p: Size) => (p.width > p.height ? Math.round((p.height * 2) / 3) : p.width);

export const SLOTS: Record<Kind, Slot> = {
  poster: { least: 1000, enough: 2000, across: upright },
  // How many pixels it needs is told with the question.
  card: { least: CARD_PIXELS, enough: 2000, across: upright },
  // A strip is cropped to its height: 400 of AniList's banner's 1900 × 400
  // pixels would have to fill the height of the whole screen.
  // 1919 × 1080 is one of 1920 that lost a line at its edge.
  backdrop: { least: 1910, enough: 3840, across: (p) => Math.round(Math.min(p.width, (p.height * 16) / 9)) },
};

export const isSharp = (p: Size, slot: Slot): boolean => slot.across(p) >= slot.least;

/** The first of `found` that is as large as can be seen, or else the largest
 *  one. Among pictures that are sharp, one without writing comes first. */
export function best(found: Found[], slot: Slot): Found | null {
  const rank = (p: Found) => Math.min(slot.across(p), slot.enough) + (p.plain && isSharp(p, slot) ? slot.enough : 0);
  let top: Found | null = null;
  for (const p of found) if (!top || rank(p) > rank(top)) top = p;
  return top;
}
