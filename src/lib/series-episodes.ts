import { isAnimeId } from "@/lib/anime-id";
import { lruSet } from "@/lib/cache";
import { registerCache } from "@/lib/memory-profiler";
import { safeFetch as fetch } from "@/lib/safe-fetch";
import type { Meta } from "./cinemeta";
import type { PlayEpisode } from "./view";
import { tmdbDetails, tmdbSeasonEpisodes, tmdbSeasonTitles } from "./providers/tmdb";
import { bareTitle, fullTitle, tells } from "./streams/episode-titles";
import { resolveMeta } from "./meta-resource";
import { fetchEntryEpisodes } from "./providers/anime-franchise-episodes";
import { externalToKitsu } from "./providers/anime-mapping";
import { seasonsAround } from "./providers/anime-next-season";
import { parseKitsuId } from "./providers/kitsu";
import { aniZipByKitsu } from "./providers/anizip";

function animeSeriesFromStreamId(streamId: string | undefined): string | null {
  if (!streamId) return null;
  const m = /^(kitsu|mal|anilist|anidb):(\d+):/.exec(streamId);
  return m ? `${m[1]}:${m[2]}` : null;
}

async function resolveAnimeKitsuId(id: string): Promise<number | null> {
  const direct = parseKitsuId(id);
  if (direct != null) return direct;
  const ext: Array<[string, string]> = [
    ["mal:", "myanimelist"],
    ["anilist:", "anilist"],
    ["anidb:", "anidb"],
  ];
  for (const [prefix, source] of ext) {
    if (id.startsWith(prefix)) {
      const n = parseInt(id.slice(prefix.length), 10);
      return Number.isFinite(n) ? externalToKitsu(source, n) : null;
    }
  }
  return null;
}

async function getAnimeEpisodes(id: string): Promise<PlayEpisode[] | null> {
  const cacheKey = `anime:${id}`;
  if (addonEpsCache.has(cacheKey)) return addonEpsCache.get(cacheKey)!;
  const kitsuId = await resolveAnimeKitsuId(id).catch(() => null);
  if (kitsuId == null) return null;
  const [list, aniZip] = await Promise.all([
    fetchEntryEpisodes(kitsuId),
    aniZipByKitsu(kitsuId, true).catch(() => null),
  ]);
  if (list.length === 0) return null;
  // One day for all of them is the day they were listed, not the day they were aired.
  const sameDay = list.length > 1 && new Set(list.map((e) => e.airdate).filter(Boolean)).size <= 1;
  const eps = list.map(
    (e): PlayEpisode => ({
      season: e.seasonNumber || 1,
      episode: e.number,
      name: e.title || undefined,
      still: e.thumbnail ?? undefined,
      overview: e.synopsis || undefined,
      airDate: aniZip?.episodes?.[String(e.number)]?.airDateUtc ?? (sameDay ? undefined : (e.airdate ?? undefined)),
      kitsuStreamId: e.streamId,
      imdbId: e.imdbId ?? aniZip?.mappings?.imdb_id ?? undefined,
      imdbSeason: e.imdbSeason,
      imdbEpisode: e.imdbEpisode,
    }),
  );
  lruSet(addonEpsCache, cacheKey, eps, SEASON_CACHE_MAX);
  return eps;
}

/** The seasons that come after an anime entry, in order. */
export async function followingSeasons(id: string): Promise<Meta[]> {
  const kitsuId = await resolveAnimeKitsuId(id).catch(() => null);
  return kitsuId == null ? [] : (await seasonsAround(kitsuId)).after;
}

/** Each season of an anime is an entry of its own: past its first and last episode
 *  the neighbouring ones go on. */
async function animeAdjacent(
  id: string,
  eps: PlayEpisode[],
  current: At,
): Promise<Adjacent> {
  const within = computeAdjacent(eps, current);
  if ((within.prev && within.next) || !eps.some((e) => isAt(e, current))) return within;
  const kitsuId = await resolveAnimeKitsuId(id).catch(() => null);
  if (kitsuId == null) return within;
  const { before, after } = await seasonsAround(kitsuId);
  const edge = async (meta: Meta | undefined, at: 0 | -1): Promise<PlayEpisode | null> => {
    const ep = meta && (await getAnimeEpisodes(meta.id))?.at(at);
    return ep ? { ...ep, meta } : null;
  };
  return {
    prev: within.prev ?? (await edge(before.at(-1), -1)),
    next: within.next ?? (await edge(after[0], 0)),
  };
}

async function getNonStandardEpisodes(meta: Meta): Promise<PlayEpisode[] | null> {
  if (isAnimeId(meta.id)) {
    const anime = await getAnimeEpisodes(meta.id);
    if (anime) return anime;
  }
  return getAddonEpisodes(meta.id);
}

type Adjacent = { prev: PlayEpisode | null; next: PlayEpisode | null };

/** `name` tells which list the number is of; `covers`: the episodes in the file that plays. */
type At = { season: number; episode: number; name?: string; releaseName?: string; covers?: number[] };

const SEASON_CACHE_MAX = 400;
const tmdbSeasonCache = new Map<string, PlayEpisode[]>();
const addonEpsCache = new Map<string, PlayEpisode[]>();
const cinemetaListCache = new Map<string, PlayEpisode[]>();

registerCache("episodes:tmdbSeason", () => tmdbSeasonCache.size);
registerCache("episodes:addon", () => addonEpsCache.size);
registerCache("episodes:cinemetaList", () => cinemetaListCache.size);

function readAuthKey(): string | null {
  try {
    const raw = localStorage.getItem("harbor.auth");
    return raw ? ((JSON.parse(raw) as { authKey?: string }).authKey ?? null) : null;
  } catch {
    return null;
  }
}

async function getAddonEpisodes(id: string): Promise<PlayEpisode[] | null> {
  if (addonEpsCache.has(id)) return addonEpsCache.get(id)!;
  const m = await resolveMeta(readAuthKey(), "series", id).catch(() => null);
  const raw = m?.videos ?? [];
  const eps: PlayEpisode[] = [];
  for (const v of raw) {
    const season = typeof v.season === "number" ? v.season : null;
    const episode =
      typeof v.episode === "number" ? v.episode : typeof v.number === "number" ? v.number : null;
    if (season == null || episode == null || season < 1) continue;
    const ep: PlayEpisode = {
      season,
      episode,
      name: v.title || v.name || undefined,
      still: v.thumbnail,
      overview: v.overview || v.description,
    };
    const vid = (v as { id?: string }).id;
    if (vid && (vid.startsWith("kitsu:") || vid.startsWith("mal:"))) ep.kitsuStreamId = vid;
    else if (vid) ep.videoId = vid;
    eps.push(ep);
  }
  if (eps.length === 0) return null;
  eps.sort((a, b) => a.season - b.season || a.episode - b.episode);
  lruSet(addonEpsCache, id, eps, SEASON_CACHE_MAX);
  return eps;
}

export async function fetchAdjacentEpisodes(
  meta: Meta,
  current: At,
  opts: { tmdbKey: string; kitsuStreamId?: string },
): Promise<Adjacent> {
  const animeSeries = animeSeriesFromStreamId(opts.kitsuStreamId);
  if (animeSeries) {
    const eps = await getAnimeEpisodes(animeSeries);
    if (eps) return animeAdjacent(animeSeries, eps, current);
  }

  if (meta.type !== "series" && !isAnimeId(meta.id)) return { prev: null, next: null };

  if (meta.id.startsWith("tt")) {
    const eps = await loadCinemetaEpisodes(meta.id);
    const tvId = await tmdbNumbered(meta, eps, current, opts.tmdbKey);
    if (tvId != null) return tmdbAdjacent(opts.tmdbKey, tvId, current);
    return eps ? computeAdjacent(eps, current) : { prev: null, next: null };
  }

  if (meta.id.startsWith("tmdb:tv:") && opts.tmdbKey) {
    const tvId = parseInt(meta.id.split(":")[2] ?? "", 10);
    if (!Number.isFinite(tvId)) return { prev: null, next: null };
    return tmdbAdjacent(opts.tmdbKey, tvId, current);
  }

  const eps = await getNonStandardEpisodes(meta);
  if (!eps) return { prev: null, next: null };
  return isAnimeId(meta.id) ? animeAdjacent(meta.id, eps, current) : computeAdjacent(eps, current);
}

export async function fetchUpcomingEpisodes(
  meta: Meta,
  current: { season: number; episode: number },
  count: number,
  opts: { tmdbKey: string },
): Promise<PlayEpisode[]> {
  if ((meta.type !== "series" && !isAnimeId(meta.id)) || count <= 0) return [];
  if (meta.id.startsWith("tt")) {
    const eps = await loadCinemetaEpisodes(meta.id);
    if (!eps) return [];
    const idx = eps.findIndex((v) => v.season === current.season && v.episode === current.episode);
    if (idx === -1) return eps.slice(0, count);
    return eps.slice(idx + 1, idx + 1 + count);
  }
  if (meta.id.startsWith("tmdb:tv:") && opts.tmdbKey) {
    const tvId = parseInt(meta.id.split(":")[2] ?? "", 10);
    if (!Number.isFinite(tvId)) return [];
    const out: PlayEpisode[] = [];
    let season = current.season;
    let cursor = current.episode;
    while (out.length < count && season <= current.season + 3) {
      const eps = await tmdbSeason(opts.tmdbKey, tvId, season);
      const start = season === current.season
        ? eps.findIndex((e) => e.episode === cursor) + 1
        : 0;
      if (start < 0) break;
      for (let i = start; i < eps.length && out.length < count; i++) out.push(eps[i]);
      season += 1;
      cursor = 0;
    }
    return out;
  }
  const eps = await getNonStandardEpisodes(meta);
  if (!eps) return [];
  const idx = eps.findIndex((v) => v.season === current.season && v.episode === current.episode);
  if (idx === -1) return eps.slice(0, count);
  return eps.slice(idx + 1, idx + 1 + count);
}

export async function loadCinemetaEpisodes(id: string): Promise<PlayEpisode[] | null> {
  if (cinemetaListCache.has(id)) return cinemetaListCache.get(id)!;
  const res = await fetch(`https://v3-cinemeta.strem.io/meta/series/${id}.json`);
  if (!res.ok) return null;
  const json = await res.json();
  const raw = (json?.meta?.videos ?? []) as Array<{
    season?: number;
    episode?: number;
    number?: number;
    title?: string;
    name?: string;
    thumbnail?: string;
    overview?: string;
    description?: string;
    released?: string;
    firstAired?: string;
  }>;
  const eps: PlayEpisode[] = [];
  for (const v of raw) {
    const season = typeof v.season === "number" ? v.season : null;
    const episode =
      typeof v.episode === "number"
        ? v.episode
        : typeof v.number === "number"
          ? v.number
          : null;
    if (season == null || episode == null) continue;
    if (season < 1) continue;
    eps.push({
      season,
      episode,
      name: v.title || v.name || undefined,
      still: v.thumbnail,
      overview: v.overview || v.description,
      airDate: v.released || v.firstAired,
    });
  }
  eps.sort((a, b) => a.season - b.season || a.episode - b.episode);
  lruSet(cinemetaListCache, id, eps, SEASON_CACHE_MAX);
  return eps;
}

function uniqueSeasons(eps: PlayEpisode[] | null): number[] {
  if (!eps) return [];
  const set = new Set<number>();
  for (const e of eps) if (e.season >= 1) set.add(e.season);
  return [...set].sort((a, b) => a - b);
}

function animeSeasonKey(e: PlayEpisode): number {
  return e.imdbSeason != null && e.imdbSeason >= 1 ? e.imdbSeason : e.season;
}

function uniqueAnimeSeasons(eps: PlayEpisode[] | null): number[] {
  if (!eps) return [];
  const set = new Set<number>();
  for (const e of eps) {
    const s = animeSeasonKey(e);
    if (s >= 1) set.add(s);
  }
  return [...set].sort((a, b) => a - b);
}

export async function fetchSeasonList(meta: Meta, opts: { tmdbKey: string }): Promise<number[]> {
  if (meta.type !== "series" && !isAnimeId(meta.id)) return [];
  if (meta.id.startsWith("tt")) {
    return uniqueSeasons(await loadCinemetaEpisodes(meta.id));
  }
  if (meta.id.startsWith("tmdb:tv:") && opts.tmdbKey) {
    const detail = await tmdbDetails(opts.tmdbKey, meta, true).catch(() => null);
    const nums = (detail?.seasons ?? []).map((s) => s.seasonNumber).filter((n) => n >= 1);
    return [...new Set(nums)].sort((a, b) => a - b);
  }
  return uniqueAnimeSeasons(await getNonStandardEpisodes(meta));
}

export async function fetchSeasonEpisodes(
  meta: Meta,
  season: number,
  opts: { tmdbKey: string },
): Promise<PlayEpisode[]> {
  if ((meta.type !== "series" && !isAnimeId(meta.id)) || season < 1) return [];
  if (meta.id.startsWith("tt")) {
    const eps = await loadCinemetaEpisodes(meta.id);
    return (eps ?? []).filter((e) => e.season === season);
  }
  if (meta.id.startsWith("tmdb:tv:") && opts.tmdbKey) {
    const tvId = parseInt(meta.id.split(":")[2] ?? "", 10);
    if (!Number.isFinite(tvId)) return [];
    return tmdbSeason(opts.tmdbKey, tvId, season);
  }
  const eps = await getNonStandardEpisodes(meta);
  return (eps ?? []).filter((e) => animeSeasonKey(e) === season);
}

export async function fetchEpisodeList(meta: Meta, opts: { tmdbKey: string }): Promise<PlayEpisode[]> {
  if (meta.type !== "series" && !isAnimeId(meta.id)) return [];
  if (meta.id.startsWith("tt")) return (await loadCinemetaEpisodes(meta.id)) ?? [];
  if (meta.id.startsWith("tmdb:tv:") && opts.tmdbKey) {
    const seasons = await fetchSeasonList(meta, opts);
    const all: PlayEpisode[] = [];
    for (const s of seasons) all.push(...(await fetchSeasonEpisodes(meta, s, opts)));
    return all;
  }
  return (await getNonStandardEpisodes(meta)) ?? [];
}

export function nextUnwatchedAfter(
  eps: PlayEpisode[],
  from: { season: number; episode: number },
  isWatched: (season: number, episode: number) => boolean,
): PlayEpisode | null {
  const sorted = eps
    .filter((e) => e.season >= 1)
    .slice()
    .sort((a, b) => a.season - b.season || a.episode - b.episode);
  let idx = sorted.findIndex((e) => e.season === from.season && e.episode === from.episode);
  if (idx < 0) idx = 0;
  for (let i = idx; i < sorted.length; i++) {
    if (!isWatched(sorted[i].season, sorted[i].episode)) return sorted[i];
  }
  return null;
}

/**
 * The page of a title counts its episodes as TMDB does when there is a key for it, and
 * the list of an IMDb title as IMDb does. A long episode is one there and two here, and
 * going on from a number in the other list plays an episode again or skips one. The name
 * tells the lists apart: the show's id at TMDB when the number is of its list, else null.
 */
export async function tmdbNumbered(
  meta: Meta,
  imdbList: PlayEpisode[] | null,
  current: At,
  tmdbKey: string | undefined,
): Promise<number | null> {
  const name = (current.releaseName ?? current.name)?.trim();
  const counted = countedByTmdb(meta.id);
  if (!tmdbKey || (!name && !counted)) return null;
  const here = imdbList?.find((e) => isAt(e, current));
  if (name && !counted && here && (!here.name || fullTitle(here.name) === fullTitle(name))) return null;
  const detail = await tmdbDetails(tmdbKey, meta, true).catch(() => null);
  if (!detail || detail.kind !== "tv") return null;
  if (!name) return detail.id;
  const [english, shown] = await Promise.all([
    tmdbSeasonTitles(tmdbKey, detail.id, current.season).catch(() => []),
    tmdbSeason(tmdbKey, detail.id, current.season).catch(() => []),
  ]);
  const title = english.find((e) => e.episode === current.episode)?.title ?? "";
  const same = (tells(bareTitle(title)) && bareTitle(title) === bareTitle(name)) || shown.some((e) => isAt(e, current) && e.name === name);
  rememberCount(meta.id, same);
  return same ? detail.id : null;
}

const COUNT_KEY = "harbor.counted-by-tmdb.v1";

function countedIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(COUNT_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/** A title that is gone on with may come with a number and no name. */
const countedByTmdb = (id: string) => countedIds().includes(id);

function rememberCount(id: string, byTmdb: boolean): void {
  const ids = countedIds();
  if (ids.includes(id) === byTmdb) return;
  const rest = ids.filter((i) => i !== id);
  try {
    localStorage.setItem(COUNT_KEY, JSON.stringify(byTmdb ? [...rest, id].slice(-300) : rest));
  } catch {
    /* only a help for next time */
  }
}

const isAt = (e: PlayEpisode, at: { season: number; episode: number }) =>
  e.season === at.season && e.episode === at.episode;

function computeAdjacent(eps: PlayEpisode[], current: At): Adjacent {
  const idx = eps.findIndex((v) => isAt(v, current));
  if (idx === -1) return { prev: null, next: null };
  // The other half of a double is in the file that plays.
  const inFile = (e: PlayEpisode) => e.season === current.season && !!current.covers?.includes(e.episode);
  return {
    prev: eps.slice(0, idx).reverse().find((e) => !inFile(e)) ?? null,
    next: eps.slice(idx + 1).find((e) => !inFile(e)) ?? null,
  };
}

async function tmdbSeason(key: string, tvId: number, season: number): Promise<PlayEpisode[]> {
  const cacheKey = `${key}:${tvId}:${season}`;
  if (tmdbSeasonCache.has(cacheKey)) return tmdbSeasonCache.get(cacheKey)!;
  if (season < 1) return [];
  const raw = await tmdbSeasonEpisodes(key, tvId, season, true);
  const eps: PlayEpisode[] = raw
    .map((e) => ({
      season: e.seasonNumber,
      episode: e.episodeNumber,
      name: e.name || undefined,
      still: e.stillPath ? `https://image.tmdb.org/t/p/w300${e.stillPath}` : undefined,
      overview: e.overview || undefined,
      rating: e.voteAverage && e.voteAverage > 0 ? e.voteAverage : undefined,
      airDate: e.airDate || undefined,
      runtime: e.runtime && e.runtime > 0 ? e.runtime : undefined,
    }))
    .sort((a, b) => a.episode - b.episode);
  lruSet(tmdbSeasonCache, cacheKey, eps, SEASON_CACHE_MAX);
  return eps;
}

async function tmdbAdjacent(
  key: string,
  tvId: number,
  current: At,
): Promise<Adjacent> {
  const cur = await tmdbSeason(key, tvId, current.season);
  let { prev, next } = computeAdjacent(cur, current);
  if (!prev && current.season > 1) {
    const before = await tmdbSeason(key, tvId, current.season - 1);
    if (before.length > 0) prev = before[before.length - 1];
  }
  if (!next) {
    const after = await tmdbSeason(key, tvId, current.season + 1);
    if (after.length > 0) next = after[0];
  }
  return { prev, next };
}
