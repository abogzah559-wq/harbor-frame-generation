import { readStart } from "@/lib/image-cache/download";
import { sizeFromBytes, type Found, type Size } from "./choose";

/** Some pictures carry a colour profile or a preview before they say their size. */
const STARTS = [64 * 1024, 1024 * 1024];
/** Asked at the same time: every question from the Rust side is a new connection. */
const AT_ONCE = 8;
/** How wide the hosts' copies for a card are, at most. */
const CARD_PIXELS = 550;

let busy = 0;
const waiting: Array<() => void> = [];

async function inTurn<T>(run: () => Promise<T>): Promise<T> {
  // A place that becomes free is handed on, so `busy` stays as it is then.
  if (busy >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else busy++;
  try {
    return await run();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else busy--;
  }
}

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
  const size = url ? await inTurn(() => sizeOf(url)) : null;
  if (!url || !size) return [];
  // Kitsu's copy of a picture smaller than the copy is an enlarged one.
  return [{ url, ...size, card: size.width >= CARD_PIXELS ? card : undefined }];
}
