import { useMemo } from "react";
import type { StoredFavorite } from "@/lib/iptv/favorites";
import { arabicAwareMatch } from "@/lib/iptv/rtl";
import type { IptvChannel } from "@/lib/iptv/types";

/** The channels of a category that fit the search, and how many fit it in each category. */
export function useChannelFilter(
  channels: IptvChannel[],
  group: string | null,
  query: string,
  favorites: ReadonlyMap<string, StoredFavorite>,
): {
  visible: IptvChannel[];
  counts: Map<string, number>;
  /** Undefined without favorites. */
  favoritesCount: number | undefined;
} {
  const q = query.trim().toLowerCase();
  const favoritesCount = useMemo(() => {
    if (favorites.size === 0) return undefined;
    return [...favorites.values()].filter((f) => fits(f, q)).length;
  }, [favorites, q]);
  return useMemo(() => {
    const counts = new Map<string, number>();
    const visible: IptvChannel[] = [];
    for (const ch of channels) {
      if (!fits(ch, q)) continue;
      const key = ch.group ?? "Uncategorized";
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (!group || key === group) visible.push(ch);
    }
    return { visible, counts, favoritesCount };
  }, [channels, group, q, favoritesCount]);
}

const fits = (ch: { name: string; group: string | null }, q: string) =>
  !q || arabicAwareMatch(`${ch.name} ${ch.group ?? ""}`, q);
