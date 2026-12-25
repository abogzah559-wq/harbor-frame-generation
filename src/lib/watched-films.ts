import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth";
import type { Meta } from "@/lib/cinemeta";
import { tmdbImdbCached, tmdbImdbId } from "@/lib/providers/tmdb/tmdb-imdb-resolve";
import { useSettings } from "@/lib/settings";
import { libraryGet } from "@/lib/stremio";
import { stremioMovieWatched } from "@/lib/stremio-watched";
import { isMetaWatched, subscribeWatched } from "@/lib/watched-flag";

/** Which of these films were watched, in their order: here to the end, marked by
 *  hand, or in Stremio on another device. */
export function useWatchedFilms(films: Meta[]): boolean[] {
  const { settings } = useSettings();
  const { authKey } = useAuth();
  const [elsewhere, setElsewhere] = useState<ReadonlySet<string>>(new Set());
  const ids = films.map((f) => f.id).join();
  useEffect(() => {
    let alive = true;
    void (async () => {
      // Stremio, and a film played from another list, know them by their IMDb ids.
      const imdb = await Promise.all(ids.split(",").map((id) => tmdbImdbId(settings.tmdbKey, id).catch(() => null)));
      const known = imdb.filter((id): id is string => !!id);
      if (!alive || known.length === 0) return;
      const items = authKey ? await libraryGet(authKey, known).catch(() => []) : [];
      if (alive) setElsewhere(new Set(items.filter(stremioMovieWatched).map((i) => i._id)));
    })();
    return () => {
      alive = false;
    };
  }, [ids, settings.tmdbKey, authKey]);
  const marks = useSyncExternalStore(subscribeWatched, () => films.map((f) => (isMetaWatched(f.id, "movie") || elsewhere.has(tmdbImdbCached(f.id) ?? "") ? "1" : "0")).join(""));
  return useMemo(() => [...marks].map((m) => m === "1"), [marks]);
}
