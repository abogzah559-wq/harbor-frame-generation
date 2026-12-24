import { useEffect, useState } from "react";
import { useParental } from "@/lib/parental";
import { searchAll, type SearchResults } from "@/lib/search";
import { searchAnime } from "@/lib/search-anime";

/** Typing stops for this long before anything is asked. */
const TYPED_MS = 260;

/** Films, series and people for what is typed, as soon as they are there. The
 *  anime join them later: their sites are slower. */
export function useTitleSearch(typed: string, tmdbKey: string): { results: SearchResults | null; loading: boolean } {
  const { anime: noAnime } = useParental().hiddenTabs;
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const query = typed.trim();
  useEffect(() => {
    setLoading(!!query);
    if (!query) return setResults(null);
    let alive = true;
    const timer = window.setTimeout(async () => {
      const anime = noAnime ? Promise.resolve([]) : searchAnime(query).catch(() => []);
      const found = await searchAll(tmdbKey, query).catch(() => null);
      const empty = !found || found.movies.length + found.series.length + found.people.length === 0;
      if (!alive) return;
      if (found && !empty) {
        setResults(found);
        setLoading(false);
      }
      const hits = await anime;
      if (!alive) return;
      if (found) setResults({ ...found, anime: hits });
      setLoading(false);
    }, TYPED_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, tmdbKey, noAnime]);
  return { results, loading };
}
