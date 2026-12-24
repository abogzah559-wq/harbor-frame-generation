import { createAddonCatalogFetcher, normalizeName, type AddonRow } from "@/lib/addons";
import { topMovies, topSeries, type Meta } from "@/lib/cinemeta";
import {
  jikanNewReleases,
  jikanTopAiring,
  jikanTopPopular,
  jikanUpcoming,
  stripFranchiseSuffix,
} from "@/lib/providers/jikan";
import { anilistCatalog, type AnilistParams } from "@/lib/nuvio/anilist-source";
import { tmdbMovieRow, tmdbSeriesRow, tmdbTrending } from "@/lib/providers/tmdb";
import { type Settings } from "@/lib/settings";
import type { HomeRow, RowSpec } from "./home-types";

export const MAX_PER_ROW = 30;

export function buildTmdbSpecs(settings: Settings): RowSpec[] {
  const key = settings.tmdbKey;
  const region = settings.region;
  return [
    { key: "tmdb-trending-movies", type: "movie", name: "Trending This Week", fetcher: (p) => tmdbTrending(key, "movie", "week", p) },
    { key: "tmdb-now-playing", type: "movie", name: "In Theaters Now", noDedup: true, fetcher: (p) => tmdbMovieRow(key, "now_playing", region, p) },
    { key: "tmdb-popular-movies", type: "movie", name: "Popular Movies", fetcher: (p) => tmdbMovieRow(key, "popular", region, p) },
    { key: "tmdb-trending-tv", type: "series", name: "Trending Series", fetcher: (p) => tmdbTrending(key, "tv", "week", p) },
    { key: "tmdb-on-the-air", type: "series", name: "On The Air", noDedup: true, fetcher: (p) => tmdbSeriesRow(key, "on_the_air", p) },
    { key: "tmdb-popular-tv", type: "series", name: "Popular Series", fetcher: (p) => tmdbSeriesRow(key, "popular", p) },
    { key: "tmdb-top-rated-tv", type: "series", name: "Top Rated Series", fetcher: (p) => tmdbSeriesRow(key, "top_rated", p) },
    { key: "tmdb-top-rated-movies", type: "movie", name: "Top Rated Movies", fetcher: (p) => tmdbMovieRow(key, "top_rated", region, p) },
  ];
}

type BuiltRows = { rows: HomeRow[]; hero: Meta[] };

/** One slow list does not hold the others back for longer than this. */
const LISTS_WAIT_MS = 2500;

/** `onPartial` gets the rows that have arrived when some are slow. */
export async function buildTmdbRows(settings: Settings, onPartial?: (built: BuiltRows) => void): Promise<BuiltRows> {
  const specs = buildTmdbSpecs(settings);
  const pages: Meta[][] = specs.map(() => []);
  const all = Promise.all(
    specs.map(async (s, i) => {
      pages[i] = await s.fetcher(1).catch(() => [] as Meta[]);
    }),
  );
  if (onPartial) {
    const timer = setTimeout(() => {
      const built = tmdbRowsFrom(specs, pages);
      if (built.rows.length > 0) onPartial(built);
    }, LISTS_WAIT_MS);
    void all.then(() => clearTimeout(timer));
  }
  await all;
  return tmdbRowsFrom(specs, pages);
}

function tmdbRowsFrom(specs: RowSpec[], pages: Meta[][]): BuiltRows {
  const rows: HomeRow[] = specs
    .map((spec, i) => ({
      key: spec.key,
      type: spec.type,
      name: spec.name,
      metas: pages[i],
      page: 1,
      hasMore: pages[i].length > 0,
      noDedup: spec.noDedup,
      fetcher: spec.fetcher,
    }))
    .filter((r) => r.metas.length > 0);

  const byKey = (k: string) => rows.find((r) => r.key === k)?.metas ?? [];
  const hero = [
    byKey("tmdb-trending-movies")[0],
    byKey("tmdb-trending-tv")[0],
    byKey("tmdb-now-playing")[0],
    byKey("tmdb-on-the-air")[0],
  ].filter(Boolean) as Meta[];
  return { rows, hero };
}

export async function buildCinemetaRows() {
  const [
    movies,
    series,
    mDrama,
    mComedy,
    mAction,
    mScifi,
    mThriller,
    mAnimation,
    mHorror,
    mRomance,
    mAdventure,
    mDocumentary,
    mMystery,
    mFantasy,
    sDrama,
    sComedy,
    sCrime,
  ] = await Promise.all([
    topMovies().catch(() => [] as Meta[]),
    topSeries().catch(() => [] as Meta[]),
    topMovies("Drama").catch(() => [] as Meta[]),
    topMovies("Comedy").catch(() => [] as Meta[]),
    topMovies("Action").catch(() => [] as Meta[]),
    topMovies("Sci-Fi").catch(() => [] as Meta[]),
    topMovies("Thriller").catch(() => [] as Meta[]),
    topMovies("Animation").catch(() => [] as Meta[]),
    topMovies("Horror").catch(() => [] as Meta[]),
    topMovies("Romance").catch(() => [] as Meta[]),
    topMovies("Adventure").catch(() => [] as Meta[]),
    topMovies("Documentary").catch(() => [] as Meta[]),
    topMovies("Mystery").catch(() => [] as Meta[]),
    topMovies("Fantasy").catch(() => [] as Meta[]),
    topSeries("Drama").catch(() => [] as Meta[]),
    topSeries("Comedy").catch(() => [] as Meta[]),
    topSeries("Crime").catch(() => [] as Meta[]),
  ]);
  const make = (
    key: string,
    type: "movie" | "series",
    name: string,
    metas: Meta[],
  ): HomeRow => ({ key, type, name, metas, page: 1, hasMore: false });
  const rows: HomeRow[] = [
    make("cm-top-movies", "movie", "Top 10 on Stremio", movies.slice(0, 10)),
    make("cm-popular", "movie", "Popular Movies", movies.slice(10, 40)),
    make("cm-drama", "movie", "Top 10 Drama", mDrama.slice(0, 10)),
    make("cm-trending-tv", "series", "Trending Series", series.slice(0, 30)),
    make("cm-comedy", "movie", "Top 10 Comedy", mComedy.slice(0, 10)),
    make("cm-action", "movie", "Action Hits", mAction.slice(0, 30)),
    make("cm-scifi", "movie", "Sci-Fi & Fantasy", mScifi.slice(0, 30)),
    make("cm-thriller", "movie", "Thrillers", mThriller.slice(0, 30)),
    make("cm-animation", "movie", "Animated Movies", mAnimation.slice(0, 30)),
    make("cm-horror", "movie", "Horror", mHorror.slice(0, 30)),
    make("cm-romance", "movie", "Romance", mRomance.slice(0, 30)),
    make("cm-adventure", "movie", "Adventure", mAdventure.slice(0, 30)),
    make("cm-documentary", "movie", "Documentaries", mDocumentary.slice(0, 30)),
    make("cm-mystery", "movie", "Mystery", mMystery.slice(0, 30)),
    make("cm-fantasy", "movie", "Fantasy", mFantasy.slice(0, 30)),
    make("cm-drama-tv", "series", "Drama Series", sDrama.slice(0, 30)),
    make("cm-comedy-tv", "series", "Comedy Series", sComedy.slice(0, 30)),
    make("cm-crime-tv", "series", "Crime Series", sCrime.slice(0, 30)),
  ].filter((r) => r.metas.length > 0);
  const hero = [movies[0], series[0], mDrama[0], mComedy[0], mAction[0], mScifi[0]]
    .filter(Boolean) as Meta[];
  return { rows, hero };
}

/** One quick probe: on networks where the MyAnimeList API can't be reached,
 *  go straight to AniList instead of waiting out a dozen timeouts. */
let jikanProbe: Promise<boolean> | null = null;
function jikanReachable(): Promise<boolean> {
  jikanProbe ??= (async () => {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 5000);
    try {
      const r = await fetch("https://api.jikan.moe/v4/top/anime?limit=1", { signal: ac.signal });
      return r.ok || r.status === 429;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  })();
  return jikanProbe;
}

export async function buildAnimeHomeRows(): Promise<HomeRow[]> {
  const cleanMetas = (list: Meta[]): Meta[] =>
    list.map((m) => {
      const cleaned = stripFranchiseSuffix(m.name);
      return cleaned === m.name ? m : { ...m, name: cleaned };
    });
  const fetchMany = async (
    fn: (page: number) => Promise<Meta[]>,
    pages: number,
  ): Promise<Meta[]> => {
    const results = await Promise.all(
      Array.from({ length: pages }, (_, i) => fn(i + 1).catch(() => [] as Meta[])),
    );
    const seen = new Set<string>();
    const out: Meta[] = [];
    for (const list of results) {
      for (const m of list) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        out.push(m);
      }
    }
    return out;
  };
  try {
    const jikanUp = await jikanReachable();
    let [airing, newest, popular, upcoming] = jikanUp
      ? await Promise.all([
          fetchMany(jikanTopAiring, 3),
          fetchMany(jikanNewReleases, 3),
          fetchMany(jikanTopPopular, 3),
          fetchMany(jikanUpcoming, 3),
        ])
      : [[], [], [], []] as Meta[][];
    // Jikan (the MyAnimeList API) isn't reachable from every network: use AniList then
    if (airing.length + newest.length + popular.length + upcoming.length === 0) {
      const al = (p: AnilistParams) => fetchMany((page) => anilistCatalog(p, page), 2);
      [airing, newest, popular, upcoming] = await Promise.all([
        al({ status: "RELEASING", sort: "TRENDING_DESC" }),
        al({ status: "RELEASING", sort: "START_DATE_DESC" }),
        al({ sort: "POPULARITY_DESC" }),
        al({ status: "NOT_YET_RELEASED", sort: "POPULARITY_DESC" }),
      ]);
    }
    const out: HomeRow[] = [];
    if (airing.length >= 6) {
      out.push({
        key: "anime-airing",
        type: "series",
        name: "Trending Anime",
        metas: cleanMetas(airing).slice(0, 60),
        page: 3,
        hasMore: false,
        noDedup: true,
      });
    }
    if (newest.length >= 6) {
      out.push({
        key: "anime-new",
        type: "series",
        name: "New Anime Releases",
        metas: cleanMetas(newest).slice(0, 60),
        page: 3,
        hasMore: false,
        noDedup: true,
      });
    }
    if (popular.length >= 6) {
      out.push({
        key: "anime-popular",
        type: "series",
        name: "Popular Anime",
        metas: cleanMetas(popular).slice(0, 60),
        page: 3,
        hasMore: false,
        noDedup: true,
      });
    }
    if (upcoming.length >= 6) {
      out.push({
        key: "anime-upcoming",
        type: "series",
        name: "Upcoming Anime",
        metas: cleanMetas(upcoming).slice(0, 60),
        page: 3,
        hasMore: false,
        noDedup: true,
      });
    }
    return out;
  } catch {
    return [];
  }
}

const STREAMING_SERVICE_PATTERNS = [
  /\bnetflix\b/,
  /\bdisney\s*\+?\b/,
  /\bdisney\s*plus\b/,
  /\bhulu\b/,
  /\bprime\s*video\b/,
  /\bamazon\s*prime\b/,
  /\bapple\s*tv\s*\+?\b/,
  /\bappletv\b/,
  /\bhbo\s*max\b/,
  /\bmax\b/,
  /\bparamount\s*\+?\b/,
  /\bpeacock\b/,
  /\bstarz\b/,
  /\bshowtime\b/,
  /\bcrunchyroll\b/,
];

export function isStreamingServiceRow(name: string): boolean {
  const n = (name ?? "").toLowerCase();
  return STREAMING_SERVICE_PATTERNS.some((rx) => rx.test(n));
}

export function mergeRows(
  built: HomeRow[],
  addons: AddonRow[],
  opts: { dedup?: boolean } = {},
): HomeRow[] {
  const dedup = opts.dedup ?? true;
  const seen = new Set<string>();
  const out: HomeRow[] = [];
  for (const r of built) {
    if (dedup) seen.add(normalizeName(r.name, r.type));
    out.push(r);
  }
  for (const a of addons) {
    if (dedup) {
      const key = normalizeName(a.name, a.type);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const step = a.metas.length;
    const more = a.more;
    const origin = a.metas[0]?.addonOrigin;
    const canPage = !!more && step > 0;
    out.push({
      key: a.key,
      type: a.type as "movie" | "series",
      name: a.name,
      metas: a.metas,
      page: 1,
      hasMore: canPage,
      fetcher:
        canPage && more
          ? createAddonCatalogFetcher(more, {
              initialPageSize: step,
              mapMeta: origin ? (m) => ({ ...m, addonOrigin: origin }) : undefined,
            })
          : undefined,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Instant home: the last rows that loaded are kept on disk and shown at once
// on the next start, then replaced by fresh ones as they arrive.

const HOME_CACHE_PREFIX = "harbor.home.rows.v1";
const HOME_CACHE_MAX_PER_ROW = 24;

type CachedHomeRow = Pick<HomeRow, "key" | "type" | "name" | "noDedup"> & { metas: Meta[] };
type CachedHome = { rows: CachedHomeRow[]; hero: Meta[]; at: number; scope?: string };

export function homeCacheKey(settings: Settings, authKey: string | null): string {
  const lang = settings.tmdbLanguage || "ar";
  return `${HOME_CACHE_PREFIX}:${settings.homeMode}:${lang}:${settings.region}:${authKey ? "a" : "-"}:${settings.tmdbKey ? "t" : "-"}`;
}

/** `scope`: whose rows these are; rows saved for another one are not returned. */
export function readHomeCache(key: string, specs: RowSpec[], scope?: string): { rows: HomeRow[]; hero: Meta[] } | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as CachedHome;
    if (!data || !Array.isArray(data.rows) || data.rows.length === 0 || data.scope !== scope) return null;
    const fetchers = new Map(specs.map((s) => [s.key, s.fetcher]));
    const rows: HomeRow[] = data.rows
      .filter((r) => r && typeof r.key === "string" && Array.isArray(r.metas) && r.metas.length > 0)
      .map((r) => {
        const fetcher = fetchers.get(r.key);
        return { ...r, page: 1, hasMore: !!fetcher, fetcher };
      });
    return rows.length > 0 ? { rows, hero: Array.isArray(data.hero) ? data.hero : [] } : null;
  } catch {
    return null;
  }
}

export function writeHomeCache(key: string, rows: HomeRow[], hero: Meta[], scope?: string): void {
  if (rows.length === 0) return localStorage.removeItem(key);
  const data: CachedHome = {
    rows: rows
      .filter((r) => !r.sourceRow && r.metas.length > 0)
      .map((r) => ({
        key: r.key,
        type: r.type,
        name: r.name,
        noDedup: r.noDedup,
        metas: r.metas.slice(0, HOME_CACHE_MAX_PER_ROW),
      })),
    hero: hero.slice(0, 8),
    at: Date.now(),
    scope,
  };
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Storage full: drop older home caches and try once more.
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith(HOME_CACHE_PREFIX) && k !== key) localStorage.removeItem(k);
      }
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      /* give up quietly; the home still loads from the network */
    }
  }
}
