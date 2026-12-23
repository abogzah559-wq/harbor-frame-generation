import { t } from "@/lib/i18n";
import type { Meta } from "@/lib/cinemeta";
import type { HomeRow } from "@/views/home/home-types";
import { ARABIC_ROWS } from "./index";

/** `onLost`: the key of a row that could not be had (none of these lists is ever
 *  really empty). */
export async function buildArabicHomeRows(tmdbKey: string, onLost?: (key: string) => void): Promise<HomeRow[]> {
  if (!tmdbKey) return [];
  const firstPages = await Promise.all(
    ARABIC_ROWS.map((def) => def.fetch(tmdbKey, 1).catch(() => [] as Meta[])),
  );
  return ARABIC_ROWS.map((def, i) => {
    const metas = firstPages[i];
    if (metas.length === 0) onLost?.(`arabic-${def.id}`);
    return {
      key: `arabic-${def.id}`,
      type: def.type,
      name: t(def.titleKey),
      metas,
      page: 1,
      hasMore: metas.length > 0,
      noDedup: true,
      fetcher: (page: number) => def.fetch(tmdbKey, page),
    };
  }).filter((row) => row.metas.length > 0);
}
