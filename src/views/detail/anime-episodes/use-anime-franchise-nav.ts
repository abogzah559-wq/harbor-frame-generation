import { useMemo } from "react";
import { placeLabel, type FranchiseEntry } from "@/lib/providers/anime-franchise";
import { t, useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import type { PickerItem } from "../series-episodes/season-arc-picker";

type AnimeOrder = { items: PickerItem[]; activeKey: string; onSelect: (key: string) => void } | null;

/** A season by its number, with the name it has of its own; the rest by name. */
export function franchiseItem({ meta, place, episodeCount, startDate, isUpcoming }: FranchiseEntry): PickerItem {
  const season = place.kind === "season";
  return {
    key: meta.id,
    name: season ? placeLabel(place) : "",
    meta: season && !place.named ? undefined : meta,
    kind: season || place.kind === "series" ? undefined : place.kind === "special" && (episodeCount ?? 0) > 1 ? t("Specials") : placeLabel(place),
    count: episodeCount ?? 0,
    year: startDate?.slice(0, 4),
    isUpcoming,
    extra: !season && place.kind !== "series",
    related: place.kind === "series",
  };
}

/** The seasons of an anime are pages of their own. An order that splits the page's
 *  own episodes takes the place of its season. */
export function useAnimeFranchiseNav(order: AnimeOrder, franchise: FranchiseEntry[], currentId: string, episodes: number) {
  const language = useT();
  const { openMeta } = useView();
  const items = useMemo(() => {
    const entries = franchise.length > 1 ? franchise.map((f) => ({ ...franchiseItem(f), current: f.meta.id === currentId })) : [];
    // The sites give no number for a series that still runs, the page has its episodes.
    for (const i of entries) if (i.current) i.count ||= episodes;
    if (!order) return entries;
    if (!entries.some((i) => i.current)) return [...order.items, ...entries];
    return entries.flatMap(({ current, ...item }): PickerItem[] => (current ? order.items : [item]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, franchise, currentId, episodes, language]);

  return {
    pickerItems: items,
    activeKey: order?.activeKey ?? currentId,
    selectPickerItem: (key: string) => {
      const entry = franchise.find((f) => f.meta.id === key);
      if (!entry) order?.onSelect(key);
      else if (key !== currentId) openMeta(entry.meta);
    },
  };
}
