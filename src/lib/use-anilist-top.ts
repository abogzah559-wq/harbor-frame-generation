import { useEffect, useState } from "react";
import { fetchAnilistTopAnime, fetchAnilistTrendingAnime } from "@/lib/anilist/browse";
import type { Meta } from "@/lib/cinemeta";

const cache: Record<string, Meta[]> = {};
const inflight: Record<string, Promise<Meta[]> | undefined> = {};

/** null while it is being asked for. */
function useBrowse(key: "top" | "trending"): Meta[] | null {
  const [metas, setMetas] = useState<Meta[] | null>(() => cache[key] ?? null);

  useEffect(() => {
    if (cache[key]) {
      setMetas(cache[key]);
      return;
    }
    let cancelled = false;
    if (!inflight[key]) {
      const fetcher = key === "top" ? fetchAnilistTopAnime(100) : fetchAnilistTrendingAnime(40);
      inflight[key] = fetcher.then((list) => {
        cache[key] = list;
        return list;
      });
    }
    inflight[key]
      ?.then((list) => {
        if (!cancelled) setMetas(list);
      })
      .catch((e) => {
        console.error(`[useBrowse] Anilist ${key} fetch failed:`, e);
        inflight[key] = undefined;
        if (!cancelled) setMetas([]);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  return metas;
}

export function useAnilistTop(): Meta[] | null {
  return useBrowse("top");
}

export function useAnilistTrending(): Meta[] | null {
  return useBrowse("trending");
}
