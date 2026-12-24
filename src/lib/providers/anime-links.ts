import { lruSet } from "@/lib/cache";
import { gathered } from "@/lib/gather";
import { kept } from "@/lib/kept-answers";

/** The same anime on the other sites. */
export type AnimeLinks = {
  /** every id Harbor uses for it */
  ids: string[];
  anilist?: number;
  kitsu?: number;
  imdb?: string;
  tvdb?: number;
  /** 0 for what TheTVDB lists among a show's specials */
  tvdbSeason?: number;
  tmdb?: { kind: "movie" | "tv"; id: number; season?: number };
  /** IMDb, TMDB and TheTVDB have one entry for a whole show, the anime sites one
   *  for each season and special. False for a later season and for a special:
   *  the show's poster is not theirs. */
  isShow: boolean;
};

type Answer = {
  anilist?: number | null;
  kitsu?: number | null;
  myanimelist?: number | null;
  anidb?: number | null;
  imdb?: string | null;
  thetvdb?: number | null;
  themoviedb?: number | null;
  media?: string | null;
  "themoviedb-season"?: number | null;
  "thetvdb-season"?: number | null;
};

const SERVICE = "https://relations.yuna.moe/api/v2/ids";
const WANTED = "anilist,kitsu,myanimelist,anidb,imdb,thetvdb,themoviedb,media,themoviedb-season,thetvdb-season";
/** The service takes this many in one question. */
const MOST = 100;
const TIMEOUT_MS = 8000;
const REMEMBERED = 1000;

const SITES = { kitsu: "kitsu", mal: "myanimelist", anilist: "anilist", anidb: "anidb" } as const;
type Site = keyof typeof SITES;
/** One number the service does not take, and it refuses the whole question. */
const ANIME_ID = /^(kitsu|mal|anilist|anidb):([1-9]\d{0,6})$/;

/** Whether it can be asked for with `animeLinks`. */
export const hasAnimeLinks = (id: string): boolean => ANIME_ID.test(id);

/** From the service's answer; without one, what the id itself says. */
export function toLinks(id: string, a?: Answer | null): AnimeLinks {
  const [, site, number] = id.match(ANIME_ID)!;
  const film = a?.media === "MOVIE";
  const tmdbSeason = a?.["themoviedb-season"] ?? undefined;
  const known: Array<[Site, number | null | undefined]> = [
    ["kitsu", a?.kitsu],
    ["mal", a?.myanimelist],
    ["anilist", a?.anilist],
    ["anidb", a?.anidb],
  ];
  return {
    ids: [...new Set([id, ...known.flatMap(([s, n]) => (n ? [`${s}:${n}`] : []))])],
    anilist: a?.anilist ?? (site === "anilist" ? Number(number) : undefined),
    kitsu: a?.kitsu ?? (site === "kitsu" ? Number(number) : undefined),
    imdb: a?.imdb?.match(/tt\d+/)?.[0],
    tvdb: a?.thetvdb ?? undefined,
    tvdbSeason: a?.["thetvdb-season"] ?? undefined,
    // A film that is listed among a show's specials has the show's number.
    tmdb: a?.themoviedb ? { kind: film && tmdbSeason === undefined ? "movie" : "tv", id: a.themoviedb, season: tmdbSeason } : undefined,
    isShow: film || (a?.["thetvdb-season"] ?? tmdbSeason ?? 1) === 1,
  };
}

const known = new Map<string, AnimeLinks>();

const ask = gathered<string, AnimeLinks>(async (ids) => {
  const questions = ids.map((id) => {
    const [, site, number] = id.match(ANIME_ID)!;
    return { [SITES[site as Site]]: Number(number) };
  });
  const res = await fetch(`${SERVICE}?include=${WANTED}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(questions),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const answers = (await res.json()) as Array<Answer | null>;
  return new Map(ids.map((id, i) => [id, toLinks(id, answers[i])]));
}, MOST);

/** Rejects when the service cannot be reached: that says nothing about the anime. */
export async function animeLinks(id: string): Promise<AnimeLinks> {
  const here = known.get(id);
  if (here) return here;
  const links = (await kept(`links ${id}`, () => ask(id).then((found) => found ?? null)))!;
  lruSet(known, id, links, REMEMBERED);
  return links;
}

type Entry = Pick<Answer, "kitsu" | "media" | "thetvdb-season" | "themoviedb-season">;

const seasonOf = (e: Entry) => e["thetvdb-season"] ?? e["themoviedb-season"] ?? 1;
const RANKS = ["TV", "TV_SHORT", "ONA", "OVA"];
const rank = (e: Entry) => (RANKS.includes(e.media ?? "") ? RANKS.indexOf(e.media!) : RANKS.length);

/** The first season among the entries a whole show has at the anime sites. */
export function firstSeason(entries: Entry[]): number | null {
  const seasons = entries.filter((e) => e.kitsu && seasonOf(e) > 0 && e.media !== "MOVIE" && e.media !== "MUSIC");
  return seasons.sort((a, b) => seasonOf(a) - seasonOf(b) || rank(a) - rank(b))[0]?.kitsu ?? null;
}

const shows = new Map<string, Promise<number | null>>();

/** Kitsu's entry of the first season of a show at IMDb or TMDB. */
export function showOnKitsu(site: "imdb" | "themoviedb", id: string | number): Promise<number | null> {
  const key = `${site}:${id}`;
  const here = shows.get(key);
  if (here) return here;
  // That a show is not an anime is kept as well.
  const asked = kept(`show ${key}`, async () => {
    const res = await fetch(`${SERVICE.replace(/ids$/, site)}?id=${id}&include=kitsu,media,thetvdb-season,themoviedb-season`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // It says 404 for a show it does not know.
    if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
    return { kitsu: res.ok ? firstSeason((await res.json()) as Entry[]) : null };
  }).then((found) => found?.kitsu ?? null);
  lruSet(shows, key, asked, REMEMBERED);
  asked.catch(() => shows.delete(key));
  return asked;
}
