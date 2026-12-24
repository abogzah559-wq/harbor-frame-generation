/**
 * Pictures for the interface: from memory, else from disk, else downloaded and
 * kept on disk for the next start. A picture is only handed out once it can be
 * drawn, so nothing on screen has to be emptied while another one loads.
 */
import { registerCache } from "@/lib/memory-profiler";
import { whenIdle } from "@/lib/when-idle";
import { download, isRemote, neverChanges, viaRust } from "./download";
import { ageOnDisk, dropPictures, onDisk, readPicture, storeReady, writePicture } from "./store";

export { onDisk, storeReady } from "./store";

export type OpenOptions = {
  /** wanted before anything else (the banner, whatever is on screen) */
  urgent?: boolean;
  /** keep a copy no wider than this (for artwork shipped far larger than it is drawn) */
  keepWidth?: number;
};
export type Picture = { src: string; from: "memory" | "disk" | "network"; release: () => void };

/** Open pictures: the ones in use, and the most recent ones that are not.
 *  `img` keeps a picture that has no bytes of its own in the webview's memory. */
type Live = { src: string; refs: number; size: number; img?: HTMLImageElement };
const live = new Map<string, Live>();
/** Limits for the ones not in use. */
const IDLE_MAX = 240;
const IDLE_BYTES = 48 * 1024 * 1024;
/** Pictures that can change under the same address (posters with ratings on
 *  them) are downloaded again, for the next start, when they are this old. */
const STALE_MS = 7 * 24 * 60 * 60 * 1000;
const inflight = new Map<string, Promise<"disk" | "network">>();
/** The disk's list is not waited for longer than this. */
const DISK_WAIT_MS = 600;

registerCache("image:open", () => live.size);

function trim(): void {
  let idle = 0;
  let bytes = 0;
  for (const l of live.values()) {
    if (l.refs > 0) continue;
    idle++;
    bytes += l.size;
  }
  for (const [url, l] of live) {
    if (idle <= IDLE_MAX && bytes <= IDLE_BYTES) return;
    if (l.refs > 0) continue;
    live.delete(url);
    close(url, l);
    idle--;
    bytes -= l.size;
  }
}

function close(url: string, l: Live): void {
  if (l.src !== url) URL.revokeObjectURL(l.src);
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
      if (--l.refs > 0) return;
      if (live.get(url) !== l) return close(url, l); // discarded meanwhile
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
      live.set(url, { src: URL.createObjectURL(kept), refs: 0, size: kept.size });
      if (!neverChanges(url) && ageOnDisk(url) > STALE_MS) keep(url, null, o.keepWidth);
      return "disk";
    }
  }
  const got = await download(url, o.urgent);
  const blob = got instanceof Blob ? got : null;
  if (blob) {
    live.set(url, { src: URL.createObjectURL(blob), refs: 0, size: blob.size });
  } else {
    // the number of bytes is not known: about one per pixel for a PNG
    const img = got as HTMLImageElement;
    live.set(url, { src: url, refs: 0, size: img.naturalWidth * img.naturalHeight, img });
  }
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

/** While something plays, the network belongs to it: copies wait, and pictures
 *  behind the player are not tried again (`usePicture`). */
let playing = false;

export function picturesWhilePlaying(on: boolean): void {
  playing = on;
  if (!on) whenIdle(pump);
}

export const isPlaying = () => playing;

function pump(): void {
  while (!playing && busy < 2 && waiting.length > 0) {
    busy++;
    void waiting.shift()!().finally(() => {
      busy--;
      whenIdle(pump);
    });
  }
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

/** Decoded, made smaller and encoded off the main thread: this can run while
 *  the page is being scrolled. A picture that is too wide is decoded twice for
 *  that: a bitmap in hand would be made smaller on the main thread. */
async function narrow(blob: Blob, width: number): Promise<Blob> {
  if (/gif|svg/.test(blob.type)) return blob;
  const full = await createImageBitmap(blob);
  const { width: from } = full;
  full.close();
  if (from <= width) return blob;
  const small = await createImageBitmap(blob, { resizeWidth: width, resizeQuality: "high" });
  const canvas = new OffscreenCanvas(small.width, small.height);
  canvas.getContext("bitmaprenderer")!.transferFromImageBitmap(small);
  const saved = await canvas.convertToBlob({ type: "image/webp", quality: 0.92 });
  return saved.size > 0 && saved.size < blob.size ? saved : blob;
}
