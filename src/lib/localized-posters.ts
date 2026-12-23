/** Addresses of posters in the user's artwork language, kept on disk: a card then
 *  starts with its final poster instead of changing it once TMDB has answered. */
import { pickedImageLangs } from "@/lib/providers/tmdb/tmdb-image-lang";

const KEY = "harbor.posters.localized.v1";
const MAX = 2000;
/** Older addresses are still shown, and looked up again in the background. */
const FRESH_MS = 14 * 24 * 60 * 60 * 1000;

type Store = { langs: string; at: Record<string, [url: string, savedAt: number]> };
let store: Store | null = null;
let timer = 0;

function load(): Store {
  const langs = pickedImageLangs().join(",");
  if (store?.langs === langs) return store;
  let kept: Store | null = null;
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as Store | null;
  } catch {
    /* start empty */
  }
  store = kept?.langs === langs && kept.at ? kept : { langs, at: {} };
  return store;
}

export function savedPoster(metaId: string): { url: string; fresh: boolean } | null {
  const hit = load().at[metaId];
  return hit ? { url: hit[0], fresh: Date.now() - hit[1] < FRESH_MS } : null;
}

export function savePoster(metaId: string, url: string): void {
  const s = load();
  delete s.at[metaId];
  s.at[metaId] = [url, Date.now()];
  if (timer) return;
  timer = window.setTimeout(() => {
    timer = 0;
    const entries = Object.entries(load().at);
    if (entries.length > MAX) store!.at = Object.fromEntries(entries.slice(-MAX));
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      /* looked up again next time */
    }
  }, 2000);
}
