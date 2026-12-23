/**
 * Pictures for the interface: from memory, else from disk, else downloaded and
 * kept on disk for the next start. A picture is only handed out once it can be
 * drawn, so nothing on screen has to be emptied while another one loads.
 */
import { registerCache } from "@/lib/memory-profiler";
import { download, isRemote, viaRust } from "./download";
import { dropPictures, onDisk, readPicture, storeReady, writePicture } from "./store";

export { onDisk, storeReady } from "./store";

export type OpenOptions = {
  /** wanted before anything else (the banner) */
  urgent?: boolean;
  /** keep a copy no wider than this (for artwork shipped far larger than it is drawn) */
  keepWidth?: number;
};
export type Picture = { src: string; from: "memory" | "disk" | "network"; release: () => void };

/** Open pictures: the ones in use, and the most recent ones that are not.
 *  `img` keeps a picture that has no bytes of its own in the webview's memory. */
type Live = { src: string; refs: number; img?: HTMLImageElement };
const live = new Map<string, Live>();
const IDLE_MAX = 240;
const inflight = new Map<string, Promise<"disk" | "network">>();
/** The disk's list is not waited for longer than this. */
const DISK_WAIT_MS = 600;

registerCache("image:open", () => live.size);

function trim(): void {
  let idle = 0;
  for (const l of live.values()) if (l.refs === 0) idle++;
  if (idle <= IDLE_MAX) return;
  for (const [url, l] of live) {
    if (l.refs > 0) continue;
    live.delete(url);
    if (l.src !== url) URL.revokeObjectURL(l.src);
    if (--idle <= IDLE_MAX) return;
  }
}

function hold(url: string, from: Picture["from"]): Picture {
  const l = live.get(url)!;
  l.refs++;
  let held = true;
  return {
    src: l.src,
    from,
    release: () => {
      if (!held) return;
      held = false;
      if (--l.refs > 0 || live.get(url) !== l) return;
      // most recently let go: last in line to be thrown away
      live.delete(url);
      live.set(url, l);
      trim();
    },
  };
}

/** What to draw right now, if the picture is already open. */
export function peekPicture(url: string | undefined): string | undefined {
  return url ? live.get(url)?.src : undefined;
}

const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function load(url: string, o: OpenOptions): Promise<"disk" | "network"> {
  if (isRemote(url)) {
    if (onDisk(url) === undefined) await Promise.race([storeReady, pause(DISK_WAIT_MS)]);
    const kept = onDisk(url) ? await readPicture(url) : null;
    if (kept) {
      live.set(url, { src: URL.createObjectURL(kept), refs: 0 });
      return "disk";
    }
  }
  const got = await download(url, o.urgent);
  const blob = got instanceof Blob ? got : null;
  live.set(url, blob ? { src: URL.createObjectURL(blob), refs: 0 } : { src: url, refs: 0, img: got as HTMLImageElement });
  if (isRemote(url)) keep(url, blob, o.keepWidth);
  return "network";
}

/** Opens a picture for drawing. Rejects when it cannot be had now. */
export async function openPicture(url: string, o: OpenOptions = {}): Promise<Picture> {
  if (live.has(url)) return hold(url, "memory");
  let p = inflight.get(url);
  if (!p) {
    p = load(url, o).finally(() => inflight.delete(url));
    inflight.set(url, p);
  }
  const from = await p;
  return live.has(url) ? hold(url, from) : openPicture(url, o);
}

/** Forgets a picture that turned out not to be one (damaged on disk, say). */
export function discardPicture(url: string): void {
  live.delete(url);
  void dropPictures([url]);
}

/** Makes sure the picture is on disk for the next start. */
export async function savePicture(url: string, o: OpenOptions = {}): Promise<boolean> {
  await storeReady;
  if (onDisk(url)) return true;
  const pic = await openPicture(url, o).catch(() => null);
  pic?.release();
  await saving.get(url);
  return onDisk(url) === true;
}

// ---- keeping copies, two at a time and out of the way of what is on screen ----

const saving = new Map<string, Promise<void>>();
const waiting: Array<() => Promise<void>> = [];
let busy = 0;

function pump(): void {
  while (busy < 2 && waiting.length > 0) {
    busy++;
    void waiting.shift()!().finally(() => {
      busy--;
      whenIdle(pump);
    });
  }
}

function whenIdle(fn: () => void): void {
  if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout: 2000 });
  else setTimeout(fn, 200);
}

function keep(url: string, blob: Blob | null, keepWidth?: number): void {
  if (saving.has(url)) return;
  const job = new Promise<void>((finished) => {
    waiting.push(async () => {
      try {
        const bytes = blob ?? (await viaRust(url));
        await writePicture(url, keepWidth ? await narrow(bytes, keepWidth) : bytes);
      } catch {
        /* drawn from the network again next time */
      } finally {
        saving.delete(url);
        finished();
      }
    });
  });
  saving.set(url, job);
  // Bytes in hand are written soon; a second download waits for the screen to settle.
  if (blob) whenIdle(pump);
  else setTimeout(() => whenIdle(pump), 3000);
}

async function narrow(blob: Blob, width: number): Promise<Blob> {
  if (/gif|svg/.test(blob.type)) return blob;
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width <= width) return blob;
    const canvas = new OffscreenCanvas(width, Math.round((bitmap.height * width) / bitmap.width));
    const ctx = canvas.getContext("2d");
    if (!ctx) return blob;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const small = await canvas.convertToBlob({ type: "image/webp", quality: 0.92 });
    return small.size > 0 && small.size < blob.size ? small : blob;
  } finally {
    bitmap.close();
  }
}
