import { tmdbName } from "@/lib/anime-names";
import type { Meta } from "../../cinemeta";
import { briefly, keepPage, keptPage } from "../../kept-pages";
import { ask, getKept, IMG } from "./tmdb-client";

export type TmdbCollection = {
  id: number;
  name: string;
  overview: string;
  poster?: string;
  backdrop?: string;
  parts: Meta[];
  genreCounts?: Record<number, number>;
};

const cache = new Map<number, Promise<TmdbCollection | null>>();

export function tmdbCollection(key: string, id: number): Promise<TmdbCollection | null> {
  if (!key || !Number.isFinite(id)) return Promise.resolve(null);
  const existing = cache.get(id);
  if (existing) return existing;
  const promise = run(key, id).then((found) => {
    // No answer is not remembered.
    if (found) keepPage(`collection:${id}`, { ...found, parts: briefly(found.parts) });
    else cache.delete(id);
    return found;
  });
  cache.set(id, promise);
  return promise;
}

/** The one shown last time, until tmdbCollection() answers. */
export function keptCollection(id: number): TmdbCollection | null {
  return keptPage(`collection:${id}`);
}

async function run(key: string, id: number): Promise<TmdbCollection | null> {
  const raw = await getKept<any>(key, `collection/${id}`);
  if (!raw) return null;
  const genreCounts: Record<number, number> = {};
  for (const p of raw.parts ?? []) {
    for (const g of p.genre_ids ?? []) {
      genreCounts[g] = (genreCounts[g] ?? 0) + 1;
    }
  }
  const parts: Meta[] = (raw.parts ?? [])
    .map(
      (p: any): Meta => ({
        id: `tmdb:movie:${p.id}`,
        type: "movie",
        name: tmdbName("movie", p.id, p.title ?? p.name ?? ""),
        poster: p.poster_path ? `${IMG}/w342${p.poster_path}` : undefined,
        background: p.backdrop_path ? `${IMG}/w780${p.backdrop_path}` : undefined,
        description: p.overview,
        releaseInfo: (p.release_date ?? "").slice(0, 4) || undefined,
        releaseDate: p.release_date || undefined,
        imdbRating: p.vote_average > 0 ? Number(p.vote_average).toFixed(1) : undefined,
      }),
    )
    .sort((a: Meta, b: Meta) => (a.releaseDate ?? "zzz").localeCompare(b.releaseDate ?? "zzz"));
  return {
    id: raw.id,
    name: raw.name ?? "",
    // Few have a story in Arabic: the English one is translated where it is shown.
    overview: raw.overview || ((await getKept<any>(key, `collection/${id}`, { language: "en" }))?.overview ?? ""),
    poster: raw.poster_path ? `${IMG}/w342${raw.poster_path}` : undefined,
    backdrop: raw.backdrop_path ? `${IMG}/original${raw.backdrop_path}` : undefined,
    parts,
    genreCounts,
  };
}

const searchCache = new Map<string, Promise<number | null>>();

function normName(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b(?:collection|trilogy|saga|series|anthology|the|007)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function collectionNameMatches(a: string, b: string): boolean {
  const na = normName(a);
  const nb = normName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const [short, long] = na.length <= nb.length ? [na, nb] : [nb, na];
  return long.startsWith(`${short} `);
}

export function tmdbSearchCollectionId(key: string, query: string): Promise<number | null> {
  if (!key || !query) return Promise.resolve(null);
  const ck = query.toLowerCase();
  const existing = searchCache.get(ck);
  if (existing) return existing;
  const promise = runSearch(key, query).catch(() => {
    // No answer is not remembered.
    searchCache.delete(ck);
    return null;
  });
  searchCache.set(ck, promise);
  return promise;
}

async function runSearch(key: string, query: string): Promise<number | null> {
  // The names to compare with are English, whatever language the user reads in.
  const raw = await ask<{ results?: Array<{ id: number; name?: string }> }>(key, "search/collection", {
    query,
    language: "en-US",
  });
  if (raw === undefined) throw new Error("no answer");
  const results = raw?.results ?? [];
  if (results.length === 0) return null;
  const want = normName(query);
  const exact = results.find((r) => normName(r.name ?? "") === want);
  if (exact) return exact.id;
  const contains = results.find((r) => collectionNameMatches(r.name ?? "", query));
  return (contains ?? results[0])?.id ?? null;
}

export type CollectionHit = { id: number; name: string; backdrop: string | null };

/** Throws when TMDB could not be asked. */
export async function tmdbSearchCollections(
  key: string,
  query: string,
  page = 1,
): Promise<{ hits: CollectionHit[]; totalPages: number }> {
  if (!key || !query.trim()) return { hits: [], totalPages: 0 };
  const raw = await ask<{
    results?: Array<{ id: number; name?: string; backdrop_path?: string | null }>;
    total_pages?: number;
  }>(key, "search/collection", { query, page: String(page) });
  if (raw === undefined) throw new Error("no answer");
  const hits = (raw?.results ?? [])
    .filter((r) => Number.isFinite(r.id) && r.name)
    .map((r) => ({
      id: r.id,
      name: r.name ?? "",
      backdrop: r.backdrop_path ? `${IMG}/w780${r.backdrop_path}` : null,
    }));
  return { hits, totalPages: Math.min(raw?.total_pages ?? 0, 500) };
}
