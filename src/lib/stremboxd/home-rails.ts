import { fetchStremboxdCatalog, fetchStremboxdManifest } from "./client";
import { stremboxdMetaToMeta } from "./to-meta";
import type { LetterboxdListRef } from "./types";
import type { Meta } from "@/lib/cinemeta";
import type { HomeRow } from "@/views/home/home-types";

const PRIORITY = new Map<string, number>([
  ["letterboxd-watchlist", 0],
  ["letterboxd-liked", 1],
  ["letterboxd-popular", 2],
  ["letterboxd-top250", 3],
]);

// Used when the manifest, which has the names, cannot be had.
const DEFAULT_NAMES: Record<string, string> = {
  "letterboxd-watchlist": "Letterboxd Watchlist",
  "letterboxd-liked": "Liked Films",
  "letterboxd-popular": "Popular This Week",
  "letterboxd-top250": "Top 250 Narrative Features",
};

const MIN_ROW_METAS = 4;

export type BuildLetterboxdRowsArgs = {
  configSegment: string;
  selectedCatalogs: string[];
  hiddenCatalogs?: string[];
  catalogOrder?: string[];
  listRefs?: LetterboxdListRef[];
};

/** `onLost`: the key of a row that is missing because its list could not be had,
 *  and not because there is too little on it. */
export async function buildLetterboxdHomeRows(
  { configSegment, selectedCatalogs, hiddenCatalogs = [], catalogOrder = [], listRefs }: BuildLetterboxdRowsArgs,
  onLost?: (key: string) => void,
): Promise<HomeRow[]> {
  if (selectedCatalogs.length === 0) return [];

  // Filter out hidden catalogs
  const hidden = new Set(hiddenCatalogs);
  const visible = selectedCatalogs.filter((id) => !hidden.has(id));
  if (visible.length === 0) return [];

  const listNameById = new Map<string, string>();
  for (const l of listRefs ?? []) {
    listNameById.set(`letterboxd-list-${l.id}`, l.name);
  }

  let manifestNames = new Map<string, string>();
  try {
    const manifest = await fetchStremboxdManifest(configSegment);
    manifestNames = new Map(manifest.catalogs.map((c) => [c.id, c.name]));
  } catch {
    /* fall back to the default names */
  }

  // Use explicit catalogOrder if set, otherwise fall back to priority
  const orderMap = new Map<string, number>();
  if (catalogOrder.length > 0) {
    catalogOrder.forEach((id, i) => orderMap.set(id, i));
  }
  const ordered = [...visible].sort((a, b) => {
    const pa = orderMap.has(a) ? orderMap.get(a)! : (PRIORITY.get(a) ?? 99) + 1000;
    const pb = orderMap.has(b) ? orderMap.get(b)! : (PRIORITY.get(b) ?? 99) + 1000;
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b);
  });

  const rows: HomeRow[] = [];

  for (const catalogId of ordered) {
    let firstPage;
    try {
      firstPage = await fetchStremboxdCatalog(configSegment, catalogId, 0);
    } catch {
      onLost?.(`letterboxd-${catalogId}`);
      continue;
    }
    if (firstPage.metas.length < MIN_ROW_METAS) continue;

    const metas = firstPage.metas.map(stremboxdMetaToMeta);
    const manifestName = manifestNames.get(catalogId);
    const listRef = listRefs?.find((r) => `letterboxd-list-${r.id}` === catalogId);
    // For custom lists, append the owner name if not already in the manifest name
    let name: string;
    if (manifestName) {
      name = manifestName;
    } else if (listRef) {
      const owner = listRef.owner ? ` · ${listRef.owner}` : "";
      name = `${listRef.name}${owner}`;
    } else {
      name = DEFAULT_NAMES[catalogId] ?? catalogId;
    }

    rows.push({
      key: `letterboxd-${catalogId}`,
      type: "movie",
      name,
      metas,
      page: 1,
      hasMore: false,
      noDedup: true,
      fetcher: async (page: number): Promise<Meta[]> => {
        const skip = (page - 1) * 100;
        const p = await fetchStremboxdCatalog(configSegment, catalogId, skip);
        return p.metas.map(stremboxdMetaToMeta);
      },
    });
  }

  return rows;
}
