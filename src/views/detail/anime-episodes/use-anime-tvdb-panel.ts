import { useEffect, useMemo, useState } from "react";
import type { KitsuEpisode } from "@/lib/providers/kitsu";
import { kitsuToTvdb } from "@/lib/providers/anime-mapping";
import {
  TVDB_OWN_ORDERS,
  tvdbLangFromIso1,
  tvdbOrderTypeHasEpisodes,
  tvdbSeasonTypes,
  tvdbSeriesByRemote,
  type TvdbOrderType,
  type TvdbSeasonTypeOption,
} from "@/lib/providers/tvdb";
import { tmdbLanguageIso } from "@/lib/providers/tmdb/tmdb-client";
import { fetchTvdbOrderBySeriesId, type TvdbOrder } from "@/lib/providers/tvdb-order";
import type { PickerItem } from "../series-episodes/season-arc-picker";
import { orderedSeasons } from "./anime-order-utils";

export type AnimeTvdbPanel = {
  items: PickerItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  visibleEpisodes: KitsuEpisode[];
  orderTypes: TvdbSeasonTypeOption[];
  activeType: TvdbOrderType;
};

export function useAnimeTvdbPanel(
  kitsuId: number | null,
  imdbId: string | null,
  episodes: KitsuEpisode[],
  seasonType: string,
  tvdbKey: string,
  enabled: boolean,
  franchiseEpisodes?: KitsuEpisode[],
): AnimeTvdbPanel | null {
  const [seriesId, setSeriesId] = useState<number | null>(null);
  const [ordering, setOrdering] = useState<TvdbOrder | null>(null);
  const [orderTypes, setOrderTypes] = useState<TvdbSeasonTypeOption[]>([]);
  const [activeType, setActiveType] = useState<TvdbOrderType>("aired");
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !tvdbKey) {
      setSeriesId(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      let sid = kitsuId != null ? await kitsuToTvdb(kitsuId).catch(() => null) : null;
      if (sid == null && imdbId?.startsWith("tt")) {
        sid = await tvdbSeriesByRemote(tvdbKey, imdbId).catch(() => null);
      }
      if (!cancelled) setSeriesId(sid);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, tvdbKey, kitsuId, imdbId]);

  useEffect(() => {
    if (!enabled || !tvdbKey || seriesId == null) {
      setOrdering(null);
      setOrderTypes([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const base = await tvdbSeasonTypes(tvdbKey, seriesId);
      const candidates = base.some((c) => c.value === "aired")
        ? base
        : [{ value: "aired" as const, label: "Aired Order" }, ...base];
      const checks = await Promise.all(
        candidates.map((c) => tvdbOrderTypeHasEpisodes(tvdbKey, seriesId, c.value)),
      );
      if (cancelled) return;
      const nonEmpty = candidates.filter((_, i) => checks[i]);
      if (nonEmpty.length === 0) {
        setOrderTypes([]);
        setOrdering(null);
        return;
      }
      const norm = (seasonType === "official" ? "aired" : seasonType) as TvdbOrderType;
      const values = new Set(nonEmpty.map((c) => c.value));
      const effective = values.has(norm) ? norm : TVDB_OWN_ORDERS.find((o) => values.has(o));
      if (!effective) {
        setOrderTypes([]);
        setOrdering(null);
        return;
      }
      setOrderTypes(nonEmpty);
      setActiveType(effective);
      const o = await fetchTvdbOrderBySeriesId(tvdbKey, seriesId, effective, tvdbLangFromIso1(tmdbLanguageIso()));
      if (!cancelled) setOrdering(o);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, tvdbKey, seriesId, seasonType]);

  const built = useMemo(() => {
    if (!ordering) return null;
    const pool = franchiseEpisodes ?? episodes;
    // The numbers of one entry start at 1 in each: across all they say nothing.
    const seasons = orderedSeasons(ordering, pool, imdbId, franchiseEpisodes && ((ep) => ep.absoluteNumber));
    if (seasons.length === 0) return null;
    return {
      items: seasons.map((s) => s.item),
      subset: new Map(seasons.map((s) => [s.item.key, s.episodes])),
      pool,
    };
  }, [ordering, episodes, franchiseEpisodes, imdbId]);

  if (!enabled || !built) return null;
  const activeKey = built.items.some((i) => i.key === sel) ? (sel as string) : built.items[0].key;
  return {
    items: built.items,
    activeKey,
    onSelect: setSel,
    visibleEpisodes: built.subset.get(activeKey) ?? built.pool,
    orderTypes,
    activeType,
  };
}
