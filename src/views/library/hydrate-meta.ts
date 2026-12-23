import { type Meta } from "@/lib/cinemeta";
import { resolveMeta } from "@/lib/meta-resource";

const metaHydrateCache = new Map<string, Promise<Meta | null>>();

export async function hydrateLibraryMeta(
  id: string,
  type: "movie" | "series",
  tmdbKey: string | null,
): Promise<Meta | null> {
  const cacheKey = `${type}:${id}`;
  const cached = metaHydrateCache.get(cacheKey);
  if (cached) return cached;
  const authKey = (() => {
    try {
      const raw = localStorage.getItem("harbor.auth");
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { authKey?: string };
      return parsed.authKey ?? null;
    } catch {
      return null;
    }
  })();
  const p = (async () => {
    if (id.startsWith("tmdb:") && tmdbKey) {
      const isTv = id.startsWith("tmdb:tv:") || id.startsWith("tmdb:series:");
      const tmdbType = isTv ? "tv" : "movie";
      const tmdbId = id.replace(/^tmdb:(movie|tv|series):/, "");
      try {
        const r = await fetch(
          `https://api.themoviedb.org/3/${tmdbType}/${tmdbId}?api_key=${tmdbKey}`,
        );
        if (r.ok) {
          const j = await r.json();
          return {
            id,
            type,
            name: j.title || j.name || "",
            poster: j.poster_path ? `https://image.tmdb.org/t/p/w342${j.poster_path}` : undefined,
            background: j.backdrop_path
              ? `https://image.tmdb.org/t/p/w780${j.backdrop_path}`
              : undefined,
            releaseInfo: (j.release_date || j.first_air_date)?.slice(0, 4),
          } as Meta;
        }
      } catch {
        /* fall through to addon resolve */
      }
    }
    return (await resolveMeta(authKey, type, id).catch(() => null)) ?? null;
  })();
  metaHydrateCache.set(cacheKey, p);
  return p;
}
