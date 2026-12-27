import { afterFirstLook, readStart } from "@/lib/image-cache/download";
import { atMost } from "@/lib/at-most";
import { sizeFromBytes, type Size } from "@/lib/image-cache/picture-size";
import type { Found } from "./choose";

/** Most pictures say their size at once; some carry a colour profile or a preview
 *  before that. */
const STARTS = [8 * 1024, 64 * 1024, 1024 * 1024];
/** Asked at the same time. */
const AT_ONCE = 8;
/** How wide the hosts' copies for a card are, at most. */
export const COPY_PIXELS = 550;

const inTurn = atMost(AT_ONCE);

/** How large the picture at this address is, from its first bytes. Null when
 *  there is none there; rejects when it could not be asked. */
async function sizeOf(url: string): Promise<Size | null> {
  for (const most of STARTS) {
    const start = await readStart(url, most, sizeFromBytes);
    if (start === "none") return null;
    if (start) return start;
  }
  return null;
}

/** The picture with its size, or nothing when there is none at this address.
 *  `card` is a smaller copy that the host has of it. */
export async function measured(url: string | null | undefined, card?: string): Promise<Found[]> {
  if (url) await afterFirstLook();
  const size = url ? await inTurn(() => sizeOf(url)) : null;
  if (!url || !size) return [];
  // Kitsu's copy of a picture smaller than the copy is an enlarged one.
  return [{ url, ...size, card: size.width >= COPY_PIXELS ? card : undefined }];
}
