/**
 * Where a picture's bytes come from when it is not on disk.
 *
 * Hosts that allow it are read with fetch(), which gives the bytes to keep. The
 * bytes of the others come from the Rust side: an <img> could draw them too, but
 * every picture would have to be downloaded a second time to keep it. Each way
 * is the other's second one when a connection fails or hangs.
 */
import { randomUuid } from "@/lib/uuid";
import { convertFileSrc } from "@tauri-apps/api/core";
import { firstOf } from "./first-of";
import { line, NEXT, NOW, SOON, type Rank } from "./line";
import { arrived, arrives, asks, resting, slowLine } from "./line-speed";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Hosts that send Access-Control-Allow-Origin with their pictures. */
const OPEN_HOSTS = new Set(["image.tmdb.org", "s4.anilist.co", "cdn.myanimelist.net", "assets.fanart.tv", "i.postimg.cc", "i.ibb.co"]);

/** An address on these hosts always gives the same picture. */
export function neverChanges(url: string): boolean {
  return OPEN_HOSTS.has(hostOf(url));
}

/** No sign of an answer in this time: ask a second way as well, whichever comes
 *  first wins. */
const SILENT_MS = 3000;
/** The Rust side gives its answer in one piece, and gives up by itself when a host
 *  is silent (SILENT in http_fetch.rs). */
const SILENT_RUST_MS = 20_000;
const GIVE_UP_MS = 30_000;
const GIVE_UP_RUST_MS = 60_000;
/** All at once, a page's pictures would be done at the same time: the last one's.
 *  A few at a time, those on the screen first, there is something to see early. On a
 *  slow line one that nobody waits for any more is given up on its way as well. */
const pictures = line(8, 3, slowLine, resting);

/** Another picture may have come on the screen. */
export const lookAtLine = pictures.look;
/** The covers of the collections: 1 to 4 MB each, and a page shows dozens. On a
 *  slow line all of them at once, some of them twice, would take so long that
 *  every one is given up. They come a few at a time, once, and have longer. */
const isHeavy = (url: string) => hostOf(url) === "art.joryuzero.com" && !url.includes("/title-logo/");
const HEAVY_GIVE_UP_MS = 120_000;
const heavy = line(3);
/** For the first bytes of a picture only. */
const START_MS = 10_000;

export function hostOf(url: string): string {
  try {
    return new URL(url, window.location.href).hostname;
  } catch {
    return "";
  }
}

/** Remote pictures only: files shipped with the app are already on disk, and
 *  addresses on the user's own network are not kept. */
export function isRemote(url: string): boolean {
  return url.startsWith("https://") && hostOf(url) !== window.location.hostname && !hostOf(url).endsWith(".localhost");
}

function asPicture(blob: Blob): Blob {
  if (blob.size === 0 || /^(text|application\/(json|xml|xhtml))/.test(blob.type)) throw new Error("not a picture");
  return blob;
}

async function viaWebview(url: string, urgent: boolean, signal: AbortSignal, alive: () => void): Promise<Blob> {
  const init: RequestInit & { priority?: string } = {
    credentials: "omit",
    // Kept in our own store; the webview's small cache is left to other things.
    cache: "no-store",
    priority: urgent ? "high" : "low",
    signal,
  };
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!res.body) return asPicture(await res.blob());
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const reader = res.body.getReader();
  let streams: ReturnType<typeof arrives> | null = null;
  try {
    for (;;) {
      alive();
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      if (streams) streams.got(value.length);
      else streams = arrives();
    }
  } finally {
    streams?.over();
  }
  return asPicture(new Blob(parts, { type: res.headers.get("content-type") ?? "" }));
}

/** Has the Rust side fetch the picture at `url`, the first `most` bytes of it when
 *  only those are wanted. It keeps its connections to the hosts open. */
async function fromRust<T>(url: string, read: (res: Response) => Promise<T>, signal?: AbortSignal, most?: number): Promise<T> {
  const tag = randomUuid();
  const rust = (question: Record<string, string>) => `${convertFileSrc("", "harborpic")}?${new URLSearchParams(question)}`;
  // Rust does not hear that a fetch was given up: it is told.
  const stop = () => void fetch(rust({ stop: tag })).catch(() => {});
  signal?.addEventListener("abort", stop, { once: true });
  try {
    return await read(await fetch(rust({ u: url, t: tag, ...(most ? { n: String(most) } : {}) }), { signal, cache: "no-store" }));
  } finally {
    signal?.removeEventListener("abort", stop);
  }
}

async function viaRust(url: string, signal?: AbortSignal): Promise<Blob> {
  if (!isTauri || !isRemote(url)) throw new Error("not available");
  return fromRust(
    url,
    async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const took = Number(res.headers.get("harbor-took") ?? NaN);
      if (took >= 0) arrived(blob.size, took);
      return asPicture(blob);
    },
    signal,
  );
}

function viaImg(url: string, urgent: boolean, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const img = new Image();
    img.decoding = "async";
    img.fetchPriority = urgent ? "high" : "auto";
    img.onload = () => ok(img);
    img.onerror = () => no(new Error("load failed"));
    signal.addEventListener("abort", () => {
      if (!img.complete) img.src = "";
      no(new Error("aborted"));
    });
    img.src = url;
  });
}

const onLine = <T>(seen: boolean, job: (stop: AbortSignal) => Promise<T>, rank: Rank): Promise<T> =>
  pictures.run((stop) => {
    const over = asks(seen);
    return job(stop).finally(() => over());
  }, rank);

/** The picture's bytes, or the loaded <img> when the host only allows that.
 *  Rejects when no way works, and when nobody wants it before its turn. */
export function download(url: string, rank: Rank): Promise<Blob | HTMLImageElement> {
  type Way = (signal: AbortSignal, alive: () => void) => Promise<Blob | HTMLImageElement>;
  const open = OPEN_HOSTS.has(hostOf(url));
  const urgent = () => rank() === NOW;
  const webview: Way = (signal, alive) => (open ? viaWebview(url, urgent(), signal, alive) : viaImg(url, urgent(), signal));
  const rust: Way = (signal) => viaRust(url, signal);
  const ways = !isTauri || !isRemote(url) ? [webview] : open ? [webview, rust] : [rust, webview];
  if (isHeavy(url)) return heavy.run((stop) => firstOf(ways, HEAVY_GIVE_UP_MS, HEAVY_GIVE_UP_MS, stop), rank);
  // Files that came with the app are here already.
  if (!/^https?:/.test(url)) return firstOf(ways, SILENT_MS, GIVE_UP_MS);
  const [silent, giveUp] = ways[0] === rust ? [SILENT_RUST_MS, GIVE_UP_RUST_MS] : [SILENT_MS, GIVE_UP_MS];
  return onLine(open, (stop) => firstOf(ways, silent, giveUp, stop), rank);
}

/** The cards of the same page have asked for their pictures by then. */
const ASK_MS = 100;

/** Resolves when everything on the screen has something to show: a banner is searched
 *  after that where the line is slow. Not later than `most` ms from now. */
export async function afterFirstLook(most = 2000): Promise<void> {
  if (!slowLine()) return;
  const pause = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));
  await pause(ASK_MS);
  await Promise.race([pictures.quiet(NEXT), pause(most)]);
}

/** Runs `job` when no picture is waited for on the screen: what cards look up beside
 *  their picture does not take the line from it. Not later than `most` ms from now. */
export function afterPictures(job: () => void, most = 8000): () => void {
  let left = false;
  const go = () => {
    if (left) return;
    left = true;
    clearTimeout(timer);
    job();
  };
  const timer = setTimeout(go, most);
  const asked = setTimeout(() => void pictures.quiet(SOON).then(go), ASK_MS);
  return () => {
    left = true;
    clearTimeout(timer);
    clearTimeout(asked);
  };
}

/** A second copy of a picture that was drawn without its bytes, to keep it. */
export const downloadToKeep = (url: string, rank: Rank): Promise<Blob> => onLine(false, (stop) => viaRust(url, stop), rank);

/** Reads a picture's first bytes, `most` of them, until `read` finds in them what
 *  it wants (null: it is not in them). "none": there is no picture at this address. */
export async function readStart<T>(url: string, most: number, read: (bytes: Uint8Array) => T | null): Promise<T | "none" | null> {
  const start = async (res: Response) => {
    if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
    if (!res.ok || !res.body) return "none";
    const reader = res.body.getReader();
    let bytes = new Uint8Array(0);
    let found: T | null = null;
    // A host that does not know ranges sends the whole file: the rest is not waited for.
    while (!found && bytes.length < most) {
      const { done, value } = await reader.read();
      if (done) break;
      const longer = new Uint8Array(bytes.length + value.length);
      longer.set(bytes);
      longer.set(value, bytes.length);
      bytes = longer;
      found = read(bytes);
    }
    void reader.cancel().catch(() => {});
    return found;
  };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), START_MS);
  try {
    // Most hosts only let the Rust side see a picture's bytes.
    if (isTauri) return await fromRust(url, start, stop.signal, most);
    return await start(await fetch(url, { headers: { Range: `bytes=0-${most - 1}` }, signal: stop.signal }));
  } finally {
    clearTimeout(timer);
  }
}
