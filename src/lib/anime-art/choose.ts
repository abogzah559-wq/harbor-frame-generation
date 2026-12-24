/**
 * Which of the pictures found for a title is its picture. Nothing here asks
 * the network, so that the choice can be tested by itself.
 */
export type Size = { width: number; height: number };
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

export type Kind = "poster" | "backdrop";

export const SLOTS: Record<Kind, Slot> = {
  // The few that lie on their side are cropped to a third of themselves.
  poster: { least: 1000, enough: 2000, across: (p) => (p.width > p.height ? Math.round((p.height * 2) / 3) : p.width) },
  // A strip is cropped to its height: 400 of AniList's banner's 1900 × 400
  // pixels would have to fill the height of the whole screen.
  backdrop: { least: 1920, enough: 3840, across: (p) => Math.round(Math.min(p.width, (p.height * 16) / 9)) },
};

/** The widest card, 190 px at the largest size and Windows' 150 %. */
export const CARD_PIXELS = 435;

export const isSharp = (p: Size, slot: Slot): boolean => slot.across(p) >= slot.least;

/** The first of `found` that is as large as can be seen, or else the largest
 *  one. Among pictures that are sharp, one without writing comes first. */
export function best(found: Found[], slot: Slot): Found | null {
  const rank = (p: Found) => Math.min(slot.across(p), slot.enough) + (p.plain && isSharp(p, slot) ? slot.enough : 0);
  let top: Found | null = null;
  for (const p of found) if (!top || rank(p) > rank(top)) top = p;
  return top;
}

/** Width and height from the first bytes of a JPEG, PNG or WebP; null when
 *  these bytes do not say. */
export function sizeFromBytes(bytes: Uint8Array): Size | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 30) return null;
  if (text(1).startsWith("PNG")) return { width: view.getUint32(16), height: view.getUint32(20) };
  if (text(0) === "RIFF" && text(8) === "WEBP") return webpSize(view, text(12));
  if (view.getUint16(0) === 0xffd8) return jpegSize(view);
  return null;
}

function webpSize(view: DataView, format: string): Size | null {
  const three = (at: number) => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
  if (format === "VP8X") return { width: three(24) + 1, height: three(27) + 1 };
  if (format === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  if (format !== "VP8L") return null;
  const bits = view.getUint32(21, true);
  return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
}

/** A JPEG says its size in its "start of frame" part, after others of any length. */
function jpegSize(view: DataView): Size | null {
  let at = 2;
  while (at + 9 <= view.byteLength) {
    if (view.getUint8(at) !== 0xff) return null;
    const marker = view.getUint8(at + 1);
    if (marker === 0xff) {
      at++;
      continue;
    }
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}
