/**
 * The pictures of folders the user added himself: company and network logos from
 * TMDB (transparent PNG or SVG in the brand's own colours) and a picture of the
 * folder's best-known title. Looked up once and remembered. The built-in folders
 * come with theirs, so that they look the same on every PC.
 */
import type { RefObject } from "react";
import { backdropKnown, hasBackdrop, titleBackdrop } from "@/lib/anime-art";
import type { Meta } from "@/lib/cinemeta";
import type { FolderLogo, SourceFolder } from "@/lib/custom-sources";
import { get } from "@/lib/providers/tmdb/tmdb-client";
import { useUntilFound } from "@/lib/until-found";

/** Answers by name. Only the `sure` ones are still there after a restart. */
function remembered<T>(storageKey: string) {
  let kept: Record<string, T> = {};
  try {
    kept = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
  } catch {
    /* looked up again */
  }
  const all: Record<string, T> = { ...kept };
  let timer = 0;
  return {
    all,
    set(name: string, value: T, sure: boolean) {
      all[name] = value;
      if (!sure) return;
      kept[name] = value;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        try {
          localStorage.setItem(storageKey, JSON.stringify(kept));
        } catch {
          /* ignore */
        }
      }, 500);
    },
  };
}

type Entry = { url: string | null; dark?: boolean };

/** In v1 a question without an answer was kept as "there is no logo". */
const logos = remembered<Entry>("harbor.nuvio-logos.v2");
try {
  localStorage.removeItem("harbor.nuvio-logos.v1");
} catch {
  /* ignore */
}

const inflight = new Map<string, Promise<Entry | null>>();

type Wanted = Exclude<FolderLogo, { kind: "none" }>;

function logoKey(l: Wanted): string {
  return l.kind === "company-search" ? `q:${l.query.toLowerCase()}` : `${l.kind}:${l.id}`;
}

type Img = { logo_path?: string | null; name?: string };

/** Rejects when TMDB did not answer: that says nothing about the logo. */
async function lookup(key: string, l: Wanted): Promise<string | null> {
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

/** Black / very dark logos vanish on Harbor's dark tiles: those get shown white.
 *  Rejects when the logo could not be looked at. */
function measureDark(url: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 48;
        c.height = 24;
        const ctx = c.getContext("2d")!;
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
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("load failed"));
    img.src = url;
  });
}

/** Null when it cannot be told now. */
export function resolveLogo(tmdbKey: string, l: Wanted): Promise<Entry | null> {
  const k = logoKey(l);
  if (logos.all[k]) return Promise.resolve(logos.all[k]);
  let p = inflight.get(k);
  if (!p) {
    p = (async () => {
      const url = await lookup(tmdbKey, l);
      const entry: Entry = { url, dark: url ? await measureDark(url) : false };
      // Somebody may add a logo that is missing today.
      logos.set(k, entry, !!url);
      return entry;
    })()
      .catch(() => null)
      .finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return p;
}

/** The logo a folder came with, or the one TMDB has for it. */
export function useFolderLogo(
  tmdbKey: string | undefined,
  { titleLogoUrl, logo }: Pick<SourceFolder, "titleLogoUrl" | "logo">,
  el: RefObject<Element | null>,
  near = true,
): Entry | null {
  const wanted = titleLogoUrl || !logo || logo.kind === "none" ? null : logo;
  const k = wanted ? logoKey(wanted) : "";
  const { found } = useUntilFound<Entry>({
    id: k,
    known: () => logos.all[k] ?? null,
    ask: () => resolveLogo(tmdbKey!, wanted!),
    el,
    active: near && !!wanted && !!tmdbKey,
  });
  return titleLogoUrl ? { url: titleLogoUrl, dark: logo?.dark } : found;
}

/* ---- picture of the folder's best-known title (never the same picture twice) ---- */

const backdrops = remembered<string>("harbor.nuvio-logo-bg.v3");
/** picture url → the tile that uses it: every tile gets its own picture. The kept
 *  ones are taken from the start, also those whose tile is not on screen yet. */
const claimedBy = new Map<string, string>();
for (const [key, url] of Object.entries(backdrops.all)) claim(key, url);
const bgInflight = new Map<string, Promise<string | null>>();

function claim(key: string, url: string | null | undefined): boolean {
  if (!url) return false;
  const owner = claimedBy.get(url);
  if (owner && owner !== key) return false;
  claimedBy.set(url, key);
  return true;
}

/** Folders whose list came without a single picture. */
const bare = new Set<string>();

/** The first title with a picture that no other tile is using, or else the
 *  first one with a picture at all. "" when none has one. Not `sure`: a better
 *  known title may have one too, but its search had no answer. */
async function firstPicture(key: string, list: Meta[]): Promise<{ url: string; sure: boolean }> {
  let taken = "";
  let sure = true;
  for (const m of list.filter(hasBackdrop)) {
    const url = await titleBackdrop(m);
    if (claim(key, url)) return { url: url!, sure };
    taken ||= url ?? "";
    if (!url && !backdropKnown(m)) sure = false;
  }
  return { url: taken, sure };
}

/** Null when the list could not be had. */
export function findBackdrop(key: string, load: () => Promise<Meta[]>): Promise<string | null> {
  let p = bgInflight.get(key);
  if (!p) {
    p = load()
      .then(async (list) => {
        const { url, sure } = await firstPicture(key, list);
        if (url) backdrops.set(key, url, sure);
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

/** What a tile has once chosen stays, whichever tiles are seen before it. */
export const keptBackdrop = (key: string): string | null => backdrops.all[key] ?? (bare.has(key) ? "" : null);

/** `failed`: there is no picture yet, and something else should stand in. */
export function useFolderBackdrop(
  key: string,
  load: () => Promise<Meta[]>,
  el: RefObject<Element | null>,
  near: boolean,
): { url: string | null; failed: boolean } {
  const { found, failed } = useUntilFound<string>({
    id: key,
    known: () => keptBackdrop(key),
    ask: () => findBackdrop(key, load),
    el,
    active: near,
  });
  return { url: found || null, failed: failed || found === "" };
}

/** The picture a folder's tile is using (for its page header). */
export function cachedFolderArt(folderId: string): string | undefined {
  return backdrops.all[`art:${folderId}`] ?? backdrops.all[`bg:${folderId}`] ?? undefined;
}
