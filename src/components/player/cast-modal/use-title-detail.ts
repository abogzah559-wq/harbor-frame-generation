import { isAnimeId } from "@/lib/anime-id";
import { useEffect, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { animeDetails } from "@/lib/providers/anime-detail";
import { useSettings } from "@/lib/settings";
import { tmdbDetails, type TmdbDetail } from "@/lib/providers/tmdb/tmdb-details";
import { imdbapiDetails } from "@/lib/providers/imdbapi/imdbapi-details";

export function useTitleDetail(meta: Meta, tmdbKey: string | null, active: boolean) {
  const { settings } = useSettings();
  const [detail, setDetail] = useState<TmdbDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const anime = isAnimeId(meta.id);
  const usedImdbFallback =
    !anime && !tmdbKey && settings.imdbApiFallback && meta.id.startsWith("tt");
  const canFetch = anime || !!tmdbKey || usedImdbFallback;

  useEffect(() => {
    if (!active) return;
    if (!canFetch) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setDetail(null);
    // The cast of an anime and its ids on the other sites come after the rest.
    let later: Array<Promise<Partial<TmdbDetail>>> = [];
    const req: Promise<TmdbDetail | null> = anime
      ? animeDetails(settings, meta).then((r) => {
          later = r?.later ?? [];
          return r?.detail ?? null;
        })
      : tmdbKey
        ? tmdbDetails(tmdbKey, meta)
        : imdbapiDetails(meta.id);
    req
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        for (const part of later) void part.then((more) => !cancelled && setDetail((now) => now && { ...now, ...more }), () => {});
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active, meta, tmdbKey, anime, settings, canFetch]);

  return { detail, loading, canFetch, needsKey: !canFetch };
}
