// One anime with everything an anime page has to put in order, as the real
// services give it: seasons that are entries of their own, a season in two
// parts, films and specials between them, a recap, a commercial and another
// series of the same story.
//
//   net.extra = fakeAnime();          // page: { kind: "meta", meta: entryOf(100) }
const TMDB = 4600;
const IMDB = "tt9990100";
const TVDB = 990100;
const STORY = "A letter with no name arrives at the harbor on the first day of winter, and the keeper of the light has until spring to find who wrote it. ".repeat(4).trim();
const reply = (body) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });

const work = (id, format, name, date, more = {}) => ({ id, kitsu: id + 5000, format, name, date, episodes: 12, minutes: 24, season: null, relations: [], ...more });
const WORKS = [
  work(100, "TV", "Sky Harbor", "2013-04-07", { season: 1, relations: [["SEQUEL", 102], ["SIDE_STORY", 101], ["SIDE_STORY", 106], ["SUMMARY", 107], ["SPIN_OFF", 108], ["SIDE_STORY", 110]] }),
  work(101, "OVA", "Sky Harbor OVA", "2014-01-09", { season: 0, episodes: 3, relations: [["PARENT", 100]] }),
  work(102, "TV", "Sky Harbor Season 2", "2017-04-01", { season: 2, relations: [["PREQUEL", 100], ["SEQUEL", 103]] }),
  work(103, "TV", "Sky Harbor Season 3", "2018-07-23", { season: 3, relations: [["PREQUEL", 102], ["SEQUEL", 104]] }),
  work(104, "TV", "Sky Harbor Season 3 Part 2", "2019-04-29", { season: 3, episodes: 10, relations: [["PREQUEL", 103], ["SEQUEL", 105]] }),
  work(105, "TV", "Sky Harbor Final Season", "2020-12-07", { season: 4, episodes: 16, relations: [["PREQUEL", 104], ["SEQUEL", 109]] }),
  work(106, "MOVIE", "Sky Harbor the Movie", "2015-06-27", { episodes: 1, minutes: 98, relations: [["PARENT", 100]] }),
  work(107, "SPECIAL", "Sky Harbor Recap", "2013-08-07", { episodes: 1, relations: [["PARENT", 100]] }),
  work(108, "TV", "Sky Harbor: School Days", "2015-10-04", { season: 1, tvdb: TVDB + 1, relations: [["PARENT", 100]] }),
  work(109, "TV", "Sky Harbor Final Season Part 2", "2099-01-10", { season: 4, status: "NOT_YET_RELEASED", relations: [["PREQUEL", 105]] }),
  work(110, "SPECIAL", "Sky Harbor x Noodles", "2014-05-01", { episodes: 1, minutes: 1, relations: [["PARENT", 100]] }),
];
const byAnilist = new Map(WORKS.map((w) => [w.id, w]));
const byKitsu = new Map(WORKS.map((w) => [w.kitsu, w]));

/** What a card hands to the page. */
export const entryOf = (id) => ({ id: `kitsu:${id + 5000}`, type: "series", name: byAnilist.get(id).name, poster: `https://pics.test/poster/${id}.png` });
export const SHOW = { tmdb: { id: `tmdb:tv:${TMDB}`, type: "series", name: "Sky Harbor", releaseInfo: "2013" }, imdb: { id: IMDB, type: "series", name: "Sky Harbor", releaseInfo: "2013" } };

const media = (w) => {
  const [year, month, day] = w.date.split("-").map(Number);
  return {
    id: w.id, type: "ANIME", format: w.format, episodes: w.episodes, duration: w.minutes, status: w.status ?? "FINISHED", averageScore: 80, seasonYear: year, isAdult: false,
    title: { english: w.name, romaji: w.name, userPreferred: w.name },
    coverImage: { extraLarge: `https://pics.test/poster/${w.id}.png` },
    bannerImage: `https://pics.test/first/${w.id}.png`,
    startDate: { year, month, day },
  };
};
const related = (w, node) => ({ relations: { edges: w.relations.map(([relationType, to]) => ({ relationType, node: node(byAnilist.get(to)) })) } });
const links = (w) => w && { kitsu: w.kitsu, anilist: w.id, myanimelist: w.id, imdb: IMDB, thetvdb: w.tvdb ?? TVDB, themoviedb: TMDB, media: w.format, "thetvdb-season": w.season, "themoviedb-season": w.season };
const kitsuAnime = (w) => ({
  id: String(w.kitsu), type: "anime",
  attributes: { titles: { en: w.name }, canonicalTitle: w.name, slug: `a${w.id}`, synopsis: `The story of ${w.name}. ${STORY}`, subtype: w.format, startDate: w.date, episodeCount: w.episodes, episodeLength: w.minutes, status: w.status ? "upcoming" : "finished", averageRating: "80", posterImage: { large: `https://pics.test/poster/${w.id}.png` }, coverImage: { large: `https://pics.test/first/${w.id}.png` } },
});
/** The eighth has no name yet, and the list comes mixed and with one twice. */
const videos = (w) => {
  const all = Array.from({ length: w.episodes }, (_, i) => i + 1);
  return [...all.slice(3), ...all.slice(0, 3), ...all.slice(1, 2)].map((n) => ({
    id: `kitsu:${w.kitsu}:${n}`, season: 1, episode: n, title: n === 8 ? "Episode 8" : `Chapter ${w.id}-${n}`,
    overview: "A letter arrives.", thumbnail: `https://pics.test/final/${w.id + n}.png`, released: new Date(Date.parse(w.date) + (n - 1) * 7 * 86_400_000).toISOString(),
    ...(w.season > 0 && { imdb_id: IMDB, imdbSeason: w.season, imdbEpisode: n + (w.id === 104 ? 12 : 0) }),
  }));
};

/** Their numbers are AniList's: at TMDB somebody else has the same. */
export const CHARACTERS = [["MAIN", 501, "Hana Mizuki", "Aoi Tanaka"], ["MAIN", 502, "Ren Kurosawa", null], ["SUPPORTING", 503, "Sora Nakamura", null]];
const characters = { edges: CHARACTERS.map(([role, id, full, voice]) => ({ role, node: { id, name: { full }, image: { large: `https://pics.test/person/${id}.png` } }, voiceActors: voice ? [{ name: { full: voice } }] : [] })) };

export function fakeAnime() {
  return (address, req) => {
    const url = new URL(address);
    const path = url.pathname;
    if (url.hostname === "translate.googleapis.com") return reply([[[url.searchParams.get("q")]]]);
    if (url.hostname === "graphql.anilist.co") {
      const { query, variables = {} } = JSON.parse(req.body ?? "{}");
      if (/characters\(/.test(query)) return reply({ data: { Media: { characters } } });
      if (!/relations/.test(query)) return reply({ data: { Page: { media: [] }, Media: null } });
      const asked = (variables.ids ?? []).map((id) => byAnilist.get(id)).filter(Boolean);
      return reply({ data: { Page: { media: asked.map((w) => ({ ...media(w), ...related(w, (n) => ({ ...media(n), ...related(n, (x) => ({ id: x.id, type: "ANIME" })) })) })) } } });
    }
    if (url.hostname === "relations.yuna.moe") {
      if (/\/(imdb|themoviedb)$/.test(path)) return reply([IMDB, String(TMDB)].includes(url.searchParams.get("id")) ? WORKS.filter((w) => !w.tvdb).map(links) : []);
      const find = (source, id) => links(source === "kitsu" ? byKitsu.get(id) : byAnilist.get(id));
      if (req.method !== "POST") return reply({ ...find(url.searchParams.get("source"), Number(url.searchParams.get("id"))), mal: null });
      return reply(JSON.parse(req.body).map((q) => find(...Object.entries(q)[0]) ?? null));
    }
    if (url.hostname === "anime-kitsu.strem.fun") {
      const w = byKitsu.get(Number(path.match(/kitsu:(\d+)/)?.[1] ?? decodeURIComponent(path).match(/kitsu:(\d+)/)?.[1]));
      return reply({ meta: w ? { id: `kitsu:${w.kitsu}`, type: "series", name: w.name, imdb_id: IMDB, videos: w.status ? [] : videos(w) } : null });
    }
    if (/^kitsu\.(io|app)$/.test(url.hostname)) {
      const one = path.match(/\/anime\/(\d+)(\/[\w-]+)?$/);
      if (one && !one[2]) return reply({ data: kitsuAnime(byKitsu.get(Number(one[1]))), included: [{ id: "1", type: "genres", attributes: { name: "Action", slug: "action" } }] });
      if (path.endsWith("/anime") && url.searchParams.has("filter[genres]")) return reply({ data: [], meta: { count: 0 } });
      return reply({ data: [], included: [], meta: { count: 0 } });
    }
    if (url.hostname === "api.themoviedb.org" && path.startsWith(`/3/tv/${TMDB}`) && !path.includes("/season/")) {
      return reply({ id: TMDB, name: "Sky Harbor", original_name: "Sky Harbor", overview: STORY, first_air_date: "2013-04-07", poster_path: "/p100.png", backdrop_path: "/b100.png", imdb_id: IMDB, external_ids: { imdb_id: IMDB }, genres: [], backdrops: [], logos: [], posters: [], seasons: [1, 2, 3, 4].map((n) => ({ id: n, season_number: n, name: `Season ${n}`, episode_count: 12 })), original_language: "ja" });
    }
    return null;
  };
}
