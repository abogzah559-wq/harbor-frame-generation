/** Continue Watching as it was last shown, so the next start draws it at once,
 *  complete, instead of building it up while the library loads. */
import { cwNameKey } from "@/lib/cw-eligible";
import type { LibraryItem } from "@/lib/stremio";

const LIST_PREFIX = "harbor.home.cw.v1:";
const LIST_MAX = 40;
const ART_KEY = "harbor.home.cw-art.v1";
const ART_MAX = 200;

type SavedList = { at: number; items: LibraryItem[] };

export function readCw(scope: string): SavedList | null {
  try {
    const data = JSON.parse(localStorage.getItem(LIST_PREFIX + scope) ?? "null") as SavedList | null;
    return data && Array.isArray(data.items) ? { at: data.at, items: data.items.filter((i) => i?._id && i.type) } : null;
  } catch {
    return null;
  }
}

export function writeCw(scope: string, items: LibraryItem[]): void {
  try {
    localStorage.setItem(LIST_PREFIX + scope, JSON.stringify({ at: Date.now(), items: items.slice(0, LIST_MAX) }));
  } catch {
    /* no room: the next start waits for the library */
  }
}

/** The saved list with what was watched on this machine since it was saved
 *  (`local`: only titles that belong in the list). */
export function withNewer(saved: SavedList, local: LibraryItem[]): LibraryItem[] {
  const newer = local.filter((i) => Date.parse(i._mtime) > saved.at);
  if (newer.length === 0) return saved.items;
  const seen = new Set(newer.flatMap((i) => [i._id, cwNameKey(i)]));
  return [...newer, ...saved.items.filter((i) => !seen.has(i._id) && !seen.has(cwNameKey(i) || i._id))];
}

/** What a card looked like once everything about its title was known. */
export type CwArt = {
  background?: string;
  logo?: string;
  name?: string;
  episode?: { season: number; episode: number; title: string };
};

let art: Map<string, CwArt> | null = null;
let timer = 0;

function loadArt(): Map<string, CwArt> {
  if (art) return art;
  try {
    art = new Map(Object.entries(JSON.parse(localStorage.getItem(ART_KEY) ?? "{}") as Record<string, CwArt>));
  } catch {
    art = new Map();
  }
  return art;
}

export function readCwArt(id: string): CwArt | undefined {
  return loadArt().get(id);
}

export function saveCwArt(id: string, patch: CwArt): void {
  const all = loadArt();
  // What could not be found this time does not erase what was found before.
  const found = Object.fromEntries(Object.entries(patch).filter(([, v]) => v != null));
  const next: CwArt = { ...all.get(id), ...found };
  all.delete(id);
  all.set(id, next);
  if (timer) return;
  timer = window.setTimeout(() => {
    timer = 0;
    while (all.size > ART_MAX) all.delete(all.keys().next().value!);
    try {
      localStorage.setItem(ART_KEY, JSON.stringify(Object.fromEntries(all)));
    } catch {
      /* looked up again next time */
    }
  }, 1000);
}
