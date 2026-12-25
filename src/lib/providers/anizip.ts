import { kept } from "@/lib/kept-answers";

const ENDPOINT = "https://api.ani.zip/mappings";
const inflight = new Map<string, Promise<AniZipMapping | null>>();

export type AniZipEpisode = {
  seasonNumber?: number;
  episodeNumber: number;
  absoluteEpisodeNumber?: number;
  tvdbShowId?: number;
  tvdbId?: number;
  anidbEid?: number;
  airDate?: string;
  airDateUtc?: string;
  runtime?: number;
  overview?: string;
  image?: string;
  rating?: string;
  finaleType?: string;
  filler?: boolean;
  titles?: Record<string, string>;
};

export type AniZipMapping = {
  titles?: Record<string, string>;
  episodes?: Record<string, AniZipEpisode>;
  /** TheTVDB's */
  images?: Array<{ coverType: string; url: string }>;
  mappings?: {
    anilist_id?: number;
    kitsu_id?: number;
    mal_id?: number;
    anidb_id?: number;
    thetvdb_id?: number;
    themoviedb_id?: number;
    imdb_id?: string;
  };
};

export async function aniZipByKitsu(kitsuId: number, latest = false): Promise<AniZipMapping | null> {
  return get(`kitsu_id=${kitsuId}`, latest);
}

export async function aniZipByAnilist(anilistId: number): Promise<AniZipMapping | null> {
  return get(`anilist_id=${anilistId}`);
}

export async function aniZipByMal(malId: number): Promise<AniZipMapping | null> {
  return get(`mal_id=${malId}`);
}

export async function aniZipByAnidb(anidbId: number): Promise<AniZipMapping | null> {
  return get(`anidb_id=${anidbId}`);
}

export async function aniZipByImdb(imdbId: string, latest = false): Promise<AniZipMapping | null> {
  return get(`imdb_id=${imdbId}`, latest);
}

export async function aniZipByTmdbTv(tmdbId: number, latest = false): Promise<AniZipMapping | null> {
  return get(`themoviedb_id=${tmdbId}`, latest);
}

/** By an id as the titles of the app carry it: "kitsu:7442", "tt0434706",
 *  "tmdb:tv:30981". */
export async function aniZipById(id: string, latest = false): Promise<AniZipMapping | null> {
  const [, site, number] = id.match(/^(kitsu|mal|anilist|anidb):(\d+)/) ?? [];
  if (site) return get(`${site}_id=${number}`, latest);
  const imdb = id.match(/^tt\d+/)?.[0];
  if (imdb) return aniZipByImdb(imdb, latest);
  const tv = id.match(/^tmdb:tv:(\d+)/)?.[1];
  return tv ? aniZipByTmdbTv(Number(tv), latest) : null;
}

const TIMEOUT_MS = 4000;
/** It could not be asked: not asked again for this long. */
const AWAY_MS = 60 * 1000;

/** Rejects when the service cannot be asked: null is its answer that it does not know the anime. */
async function get(query: string, latest = false): Promise<AniZipMapping | null> {
  const same = `${query} ${latest}`;
  const existing = inflight.get(same);
  if (existing) return existing;
  // That it does not know an anime is kept as well.
  const p = kept(`ani.zip ${query}`, async () => {
    const res = await fetch(`${ENDPOINT}?${query}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    // Anything but "there is no such anime" is a service that did not answer.
    if (!res.ok && res.status !== 404) throw new Error(`ani.zip HTTP ${res.status}`);
    return { mapping: res.ok ? ((await res.json()) as AniZipMapping) : null };
  }, latest).then((answer) => answer?.mapping ?? null);
  inflight.set(same, p);
  p.then(
    () => inflight.delete(same),
    () => setTimeout(() => inflight.delete(same), AWAY_MS),
  );
  return p;
}

export function pickEpisodeTitle(ep: AniZipEpisode | undefined): string | null {
  if (!ep?.titles) return null;
  return ep.titles.en ?? ep.titles["x-jat"] ?? ep.titles.ja ?? null;
}
