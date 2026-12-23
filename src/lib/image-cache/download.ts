/**
 * Where a picture's bytes come from when it is not on disk.
 *
 * Hosts that allow it are read with fetch(), which gives the bytes to keep.
 * The others can only be drawn by an <img>; their bytes come from the Rust side,
 * which is also the second way when the webview's own connection fails or hangs.
 */
import { fetch as rustFetch } from "@tauri-apps/plugin-http";
import { firstOf } from "./first-of";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Hosts that send Access-Control-Allow-Origin with their pictures. */
const OPEN_HOSTS = new Set(["image.tmdb.org", "s4.anilist.co", "cdn.myanimelist.net"]);

/** An address on these hosts always gives the same picture. */
export function neverChanges(url: string): boolean {
  return OPEN_HOSTS.has(hostOf(url));
}

/** No answer in this time: ask a second way as well, whichever comes first wins. */
const HEDGE_MS = 5000;
const GIVE_UP_MS = 30_000;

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

async function viaWebview(url: string, urgent: boolean, signal: AbortSignal): Promise<Blob> {
  const init: RequestInit & { priority?: string } = {
    credentials: "omit",
    // Kept in our own store; the webview's small cache is left to other things.
    cache: "no-store",
    priority: urgent ? "high" : "low",
    signal,
  };
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return asPicture(await res.blob());
}

export async function viaRust(url: string, signal?: AbortSignal): Promise<Blob> {
  if (!isTauri || !isRemote(url)) throw new Error("not available");
  const res = await rustFetch(url, { method: "GET", headers: { Accept: "image/*,*/*;q=0.5" }, signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  return asPicture(new Blob([await res.arrayBuffer()], { type }));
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

/** The picture's bytes, or the loaded <img> when the host only allows that.
 *  Rejects when no way works. */
export function download(url: string, urgent = false): Promise<Blob | HTMLImageElement> {
  const first = (signal: AbortSignal): Promise<Blob | HTMLImageElement> =>
    OPEN_HOSTS.has(hostOf(url)) ? viaWebview(url, urgent, signal) : viaImg(url, urgent, signal);
  if (!isTauri || !isRemote(url)) return firstOf([first], HEDGE_MS, GIVE_UP_MS);
  return firstOf([first, (signal) => viaRust(url, signal)], HEDGE_MS, GIVE_UP_MS);
}
