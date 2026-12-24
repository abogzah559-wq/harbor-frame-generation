/**
 * Company / network logos for collection tiles, from TMDB (transparent PNG
 * or SVG in the brand's own colours). Looked up once and remembered.
 */
import type { RefObject } from "react";
import { hasBackdrop, titleBackdrop } from "@/lib/anime-art";
import type { Meta } from "@/lib/cinemeta";
import type { FolderLogo } from "@/lib/custom-sources";
import { get } from "@/lib/providers/tmdb/tmdb-client";
import { useUntilFound } from "@/lib/until-found";

const CACHE_KEY = "harbor.nuvio-logos.v1";
type Entry = { url: string | null; dark?: boolean };

const mem: Record<string, Entry> = (() => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}");
  } catch {
    return {};
  }
})();
let flush = 0;
function remember(k: string, e: Entry) {
  mem[k] = e;
  window.clearTimeout(flush);
  flush = window.setTimeout(() => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(mem));
    } catch {
      /* ignore */
    }
  }, 500);
}

const inflight = new Map<string, Promise<Entry | null>>();

export function logoKey(l: FolderLogo): string {
  return l.kind === "company-search" ? `q:${l.query.toLowerCase()}` : `${l.kind}:${l.id}`;
}

type Img = { logo_path?: string | null; name?: string };

/** Rejects when TMDB did not answer: that says nothing about the logo. */
async function lookup(key: string, l: FolderLogo): Promise<string | null> {
  let path: string | null | undefined = null;
  if (l.kind !== "company-search") {
    const res = await get<Img>(key, `${l.kind}/${l.id}`);
    if (!res) throw new Error("no answer");
    path = res.logo_path;
  } else {
    const res = await get<{ results?: Img[] }>(key, "search/company", { query: l.query });
    if (!res?.results) throw new Error("no answer");
    const list = res.results;
    const q = l.query.toLowerCase();
    const hit =
      list.find((r) => r.logo_path && r.name?.toLowerCase() === q) ?? list.find((r) => r.logo_path);
    path = hit?.logo_path;
  }
  return path ? `https://image.tmdb.org/t/p/w500${path}` : null;
}

/** Black / very dark logos vanish on Harbor's dark tiles: those get shown white. */
function measureDark(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 48;
        c.height = 24;
        const ctx = c.getContext("2d");
        if (!ctx) return resolve(false);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let sum = 0;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 60) continue;
          sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
          n++;
        }
        resolve(n > 0 && sum / n < 0.3);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

/** Null when it cannot be told now. */
export function resolveLogo(tmdbKey: string, l: FolderLogo): Promise<Entry | null> {
  const k = logoKey(l);
  if (mem[k]) return Promise.resolve(mem[k]);
  let p = inflight.get(k);
  if (!p) {
    p = (async () => {
      const url = await lookup(tmdbKey, l);
      const entry: Entry = { url, dark: url ? await measureDark(url) : false };
      remember(k, entry);
      return entry;
    })()
      .catch(() => null)
      .finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}

export function useFolderLogo(tmdbKey: string | undefined, l: FolderLogo | undefined, el: RefObject<Element | null>, near = true): Entry | null {
  const k = l ? logoKey(l) : "";
  return useUntilFound<Entry>({
    id: k,
    known: () => mem[k] ?? null,
    ask: () => resolveLogo(tmdbKey!, l!),
    el,
    active: near && !!l && !!tmdbKey,
  }).found;
}

/* ---- picture of the folder's best-known title (never the same picture twice) ---- */

const BG_KEY = "harbor.nuvio-logo-bg.v3";
const bgMem: Record<string, string | null> = (() => {
  try {
    return JSON.parse(localStorage.getItem(BG_KEY) ?? "{}");
  } catch {
    return {};
  }
})();
/** picture url → the tile that uses it: every tile gets its own picture */
const claimedBy = new Map<string, string>();
let bgFlush = 0;
const bgInflight = new Map<string, Promise<string | null>>();

function claim(key: string, url: string | null | undefined): boolean {
  if (!url) return false;
  const owner = claimedBy.get(url);
  if (owner && owner !== key) return false;
  claimedBy.set(url, key);
  return true;
}

function rememberBg(key: string, url: string | null) {
  bgMem[key] = url;
  window.clearTimeout(bgFlush);
  bgFlush = window.setTimeout(() => {
    try {
      localStorage.setItem(BG_KEY, JSON.stringify(bgMem));
    } catch {
      /* ignore */
    }
  }, 500);
}

/** Folders whose list came without a single picture. */
const bare = new Set<string>();

/** The first title with a picture that no other tile is using, or else the
 *  first one with a picture at all. "" when none has one. */
async function firstPicture(key: string, list: Meta[]): Promise<string> {
  let taken = "";
  for (const m of list.filter(hasBackdrop)) {
    const url = await titleBackdrop(m);
    if (claim(key, url)) return url!;
    taken ||= url ?? "";
  }
  return taken;
}

/** Null when the list could not be had. */
function findBackdrop(key: string, load: () => Promise<Meta[]>): Promise<string | null> {
  let p = bgInflight.get(key);
  if (!p) {
    p = load()
      .then(async (list) => {
        const url = await firstPicture(key, list);
        if (url) rememberBg(key, url);
        else if (list.length === 0) return null;
        else bare.add(key);
        return url;
      })
      .catch(() => null)
      .finally(() => bgInflight.delete(key));
    bgInflight.set(key, p);
  }
  return p;
}

/** `failed`: there is no picture yet, and something else should stand in. */
export function useFolderBackdrop(
  key: string,
  load: () => Promise<Meta[]>,
  el: RefObject<Element | null>,
  near: boolean,
): { url: string | null; failed: boolean } {
  const known = () => {
    const kept = bgMem[key];
    return kept && claim(key, kept) ? kept : bare.has(key) ? "" : null;
  };
  const { found, failed } = useUntilFound<string>({ id: key, known, ask: () => findBackdrop(key, load), el, active: near });
  return { url: found || null, failed: failed || found === "" };
}

/** The picture a folder's tile is using (for its page header). */
export function cachedFolderArt(folderId: string): string | undefined {
  return bgMem[`art:${folderId}`] ?? bgMem[`bg:${folderId}`] ?? undefined;
}
