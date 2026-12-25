// A small, fixed internet for interface tests: TMDB lists, details and pictures,
// a Stremio library and Cinemeta answers for it. Nothing leaves the machine, and
// every answer can be delayed or failed, so a slow network can be reproduced.
//
//   const net = fakeNetwork();
//   const app = await open({ route: net.route, settings: { tmdbKey: "test" }, storage: net.signedIn });
//   net.delay = (url) => (url.includes("/images") ? 30_000 : 0);
//   net.fail = (url) => url.includes("w342");
//   net.requests  // every URL asked for so far
import { deflateSync } from "node:zlib";

const DAY = 86_400_000;
const isoDay = (t) => new Date(t).toISOString().slice(0, 10);
const json = (data) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  let c = 0xffffffff;
  for (const b of body) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4);
  return out;
}

/** A PNG; `at(x, y)` with x and y in 0..1 gives [r, g, b, a?]. */
export function png(width, height, at) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a = 255] = at(x / (width - 1), y / (height - 1));
      raw.set([r, g, b, a], y * (width * 4 + 1) + 1 + x * 4);
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const hue = (h, l) => [0, 8, 4].map((n) => {
  const k = (n + h / 30) % 12;
  const a = 0.6 * Math.min(l, 1 - l);
  return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
});

/** Bright picture with the title's own colour, so titles can be told apart. */
export function picture(id, width = 160, height = 90) {
  const h = (Number(id) * 47) % 360;
  return png(width, height, (x, y) => hue((h + x * 50) % 360, 0.62 - y * 0.15));
}

const movie = (i) => ({
  id: 1000 + i,
  title: `فيلم رقم ${i}`,
  original_title: `Movie ${i}`,
  overview: `قصة الفيلم رقم ${i}: مغامرة طويلة تجمع أبطالها في مدينة ساحلية بعد سنوات من الغياب، وتغيّر حياتهم.`,
  poster_path: `/p${1000 + i}.png`,
  backdrop_path: `/b${1000 + i}.png`,
  release_date: isoDay(Date.now() - (20 + i * 9) * DAY),
  vote_average: 7.4,
  genre_ids: [28],
  original_language: "en",
});
const series = (i, ja = false) => ({
  id: (ja ? 3000 : 2000) + i,
  name: `${ja ? "أنمي" : "مسلسل"} رقم ${i}`,
  original_name: `${ja ? "Anime" : "Series"} ${i}`,
  overview: `قصة ${ja ? "الأنمي" : "المسلسل"} رقم ${i}: عائلة صغيرة تكتشف سرًا قديمًا يقلب حياتها رأسًا على عقب في كل حلقة.`,
  poster_path: `/p${(ja ? 3000 : 2000) + i}.png`,
  backdrop_path: `/b${(ja ? 3000 : 2000) + i}.png`,
  first_air_date: isoDay(Date.now() - (15 + i * 8) * DAY),
  vote_average: 8.1,
  genre_ids: ja ? [16] : [18],
  original_language: ja ? "ja" : "en",
});
/** One anime as MyAnimeList (Jikan) gives it. */
const mal = (i) => ({
  mal_id: 4000 + i,
  title: `أنمي رقم ${i}`,
  title_english: `أنمي رقم ${i}`,
  type: "TV",
  episodes: 12,
  score: 9.1 - (i % 20) / 10,
  scored_by: 90000,
  members: 200000,
  popularity: i,
  year: 2026 - (i % 6),
  synopsis: `قصة الأنمي رقم ${i}: طالب يكتشف بابًا إلى مدينة تحت البحر، فتتغير حياته كلها.`,
  images: Object.fromEntries(["webp", "jpg"].map((kind) => [kind, { large_image_url: `https://pics.test/poster/${4000 + i}.png` }])),
  genres: [{ name: "Action" }, { name: "Fantasy" }],
});
/** Every list of Jikan begins somewhere else, so that the rows are not all the same. */
function jikan(url) {
  const page = Number(url.searchParams.get("page") ?? 1) - 1;
  const from = [...`${url.pathname}${url.searchParams.get("type") ?? ""}${url.searchParams.get("filter") ?? ""}${url.searchParams.get("genres") ?? ""}${url.searchParams.get("start_date") ?? ""}`].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 97, 7) * 30;
  if (/\/anime\/\d+/.test(url.pathname)) return json({ data: mal(1) });
  return json({ data: Array.from({ length: 25 }, (_, i) => mal(1 + from + page * 25 + i)), pagination: { has_next_page: page < 2 } });
}

const actor = (id) => ({ id, name: `ممثل ${id - 499}`, profile_path: `/p${id}.png`, known_for_department: "Acting" });
const CAST = [500, 501, 502, 503, 504, 505].map((id, i) => ({ ...actor(id), character: `شخصية ${i + 1}`, order: i }));
const page = (make, from) => ({ results: Array.from({ length: 20 }, (_, i) => make(from + i)) });

function tmdb(url) {
  const path = url.pathname.replace(/^\/3\//, "");
  const p = Number(url.searchParams.get("page") ?? 1) - 1;
  const ja = url.searchParams.get("with_original_language") === "ja";
  // The rows of one genre are not all the same, as in Jikan above.
  const row = url.searchParams.get("with_genres")
    ? [...["sort_by", "primary_release_date.gte", "primary_release_date.lte", "first_air_date.gte", "vote_average.gte", "with_original_language"].map((k) => url.searchParams.get(k) ?? "").join()].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 97, 7) * 70
    : 0;
  const lists = {
    "trending/movie/week": () => page(movie, 1 + p * 20),
    "trending/tv/week": () => page(series, 1 + p * 20),
    "movie/popular": () => page(movie, 41 + p * 20),
    "movie/top_rated": () => page(movie, 61 + p * 20),
    "discover/movie": () => page(movie, row + (ja ? 200 : 81) + p * 20),
    "tv/popular": () => page(series, 41 + p * 20),
    "tv/top_rated": () => page(series, 61 + p * 20),
    "tv/on_the_air": () => page(series, 81 + p * 20),
    "discover/tv": () => page((i) => series(i, ja), row + 1 + p * 20),
  };
  if (lists[path]) return json(lists[path]());
  if (/^search\//.test(path)) {
    const found = [1, 2, 3, 4, 5, 6].flatMap((i) => [{ ...movie(i), media_type: "movie" }, { ...series(i), media_type: "tv" }]).concat([{ ...actor(500), media_type: "person" }, { ...actor(501), media_type: "person" }]);
    const kind = path.slice(7);
    return json({ results: kind === "multi" ? found : found.filter((x) => x.media_type === kind), total_results: 14 });
  }
  const set = path.match(/^collection\/(\d+)$/);
  if (set) return json({ poster_path: "/p77.png", id: Number(set[1]), name: `سلسلة ${set[1]}`, overview: "ثلاثة أفلام عن مدينة ساحلية يعود إليها أهلها بعد سنوات من الغياب، وفي كل فيلم منها يحكي واحد منهم ما جرى له بعيدًا عنها وما الذي أعاده.", backdrop_path: `/b${set[1]}.png`, parts: [movie(1), movie(2), movie(3)] });
  const person = path.match(/^person\/(\d+)/);
  if (person) return json({ ...actor(Number(person[1])), birthday: "1980-05-04", place_of_birth: "الرياض", biography: "ممثل بدأ مسيرته على المسرح قبل أن ينتقل إلى السينما.", external_ids: {}, combined_credits: { cast: [1, 2, 3, 4, 5].map((i) => ({ ...movie(i), media_type: "movie", character: `شخصية ${i}` })), crew: [] } });
  const season = path.match(/^tv\/(\d+)\/season\/(\d+)(\/episode\/(\d+))?/);
  if (season) {
    const episodes = Array.from({ length: 10 }, (_, i) => ({ id: 9000 + i, episode_number: i + 1, season_number: Number(season[2]), name: `الحلقة ${i + 1}`, overview: "تتصاعد الأحداث حين يصل ضيف لا يتوقعه أحد.", still_path: `/b${9000 + i}.png`, air_date: isoDay(Date.now() - (90 - i * 7) * DAY), runtime: 48, vote_average: 8.2 }));
    return json(season[4] ? { ...episodes[Number(season[4]) - 1], credits: { cast: CAST, crew: [], guest_stars: [] }, images: { stills: [] } } : { id: 1, season_number: Number(season[2]), name: `الموسم ${season[2]}`, episodes });
  }
  if (/^genre\//.test(path)) return json({ genres: [{ id: 28, name: "أكشن" }, { id: 18, name: "دراما" }, { id: 16, name: "رسوم متحركة" }] });
  const one = path.match(/^(movie|tv)\/(\d+)(\/images|\/external_ids)?$/);
  if (!one) return json({ results: [] });
  const id = Number(one[2]);
  if (one[3] === "/external_ids") return json({ imdb_id: `tt${7000000 + id}` });
  if (one[3] === "/images") {
    return json({
      backdrops: [{ file_path: `/b${id}.png`, width: 3840, height: 2160, iso_639_1: null, vote_average: 6 }],
      logos: [],
      posters: [{ file_path: `/p${id}.png`, iso_639_1: "en", vote_average: 5 }],
    });
  }
  const title = id >= 3000 ? series(id - 3000, true) : one[1] === "tv" ? series(id - 2000) : movie(id - 1000);
  return json({
    ...title,
    genres: [{ id: 28, name: "أكشن" }, { id: 18, name: "دراما" }],
    original_language: "ja",
    spoken_languages: [{ iso_639_1: "ja", english_name: "Japanese", name: "日本語" }],
    production_countries: [{ iso_3166_1: "JP", name: "Japan" }, { iso_3166_1: "US", name: "United States of America" }],
    runtime: 124,
    status: one[1] === "tv" ? "Returning Series" : "Released",
    credits: { cast: CAST, crew: [{ id: 510, name: "مخرج العمل", job: "Director", department: "Directing", profile_path: "/p510.png" }] },
    aggregate_credits: { cast: CAST.map((c) => ({ ...c, roles: [{ character: c.character, episode_count: 10 }] })), crew: [] },
    recommendations: { results: [11, 12, 13, 14, 15, 16].map((i) => (one[1] === "tv" ? series(i) : movie(i))) },
    similar: { results: [21, 22, 23].map((i) => (one[1] === "tv" ? series(i) : movie(i))) },
    videos: { results: [{ key: "abc", site: "YouTube", type: "Trailer", name: "الإعلان الرسمي" }] },
    external_ids: { imdb_id: `tt${7000000 + id}` },
    keywords: { keywords: [], results: [] },
    ...(one[1] === "tv"
      ? { number_of_seasons: 2, number_of_episodes: 20, episode_run_time: [48], seasons: [1, 2].map((n) => ({ id: n, season_number: n, name: `الموسم ${n}`, episode_count: 10, poster_path: `/p${id}.png`, air_date: title.first_air_date })) }
      : {}),
  });
}

// The addon community's site and the addons the app knows by itself.
const CATEGORIES = ["Streams", "Subtitles", "Metadata", "Anime", "Torrents", "Live TV"].map((name) => ({ name, slug: name.toLowerCase().replace(" ", "+") }));
const manifestOf = (id, name) => ({
  id,
  name,
  version: "1.0.0",
  description: "إضافة تجيب مصادر من أكثر من موقع وترتبها حسب الجودة والحجم، وتشتغل مع خدمات الديبريد وبدونها.",
  logo: `https://pics.test/final/${[...id].reduce((n, c) => n + c.charCodeAt(0), 0)}.png`,
  types: ["movie", "series"],
  resources: ["stream"],
  catalogs: [],
  behaviorHints: { configurable: id.length % 2 === 0 },
});
const communityAddon = (_, i) => ({
  uuid: `u${i}`,
  url: `https://stremio-addons.net/addons/addon-${i}`,
  manifestUrl: `https://addon-${i}.test/manifest.json`,
  manifest: { ...manifestOf(`community.addon${i}`, `Addon ${i}`), background: i % 3 ? undefined : `https://pics.test/final/${i + 300}.png` },
  slug: `addon-${i}`,
  stars: 900 - i * 37,
  categories: [CATEGORIES[i % CATEGORIES.length]],
  configureUrl: null,
  createdAt: new Date(Date.now() - i * 5 * DAY).toISOString(),
  updatedAt: new Date(Date.now() - i * DAY).toISOString(),
});
function addons(url) {
  if (url.hostname === "stremio-addons.net") {
    if (url.pathname.endsWith("/categories")) return json({ categories: CATEGORIES });
    if (url.pathname.endsWith("/addons")) {
      const all = Array.from({ length: 20 }, communityAddon);
      return json({ addons: all, pagination: { page: 1, limit: 50, total: all.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false } });
    }
    return null;
  }
  if (!url.pathname.endsWith("/manifest.json") || url.hostname === "addon.test") return null;
  const name = url.hostname.split(".")[0];
  return json(manifestOf(`${name}.${url.hostname.length}`, name.replace(/^\w/, (c) => c.toUpperCase())));
}

const LIBRARY = Array.from({ length: 6 }, (_, i) => {
  const id = `tt800000${i}`;
  const at = new Date(Date.now() - (i + 1) * 3_600_000).toISOString();
  return {
    _id: id,
    type: "movie",
    name: `Library ${i}`,
    poster: `https://pics.test/poster/${900 + i}.png`,
    background: `https://pics.test/first/${900 + i}.png`,
    state: { timeOffset: 1_800_000, duration: 6_000_000, video_id: id, lastWatched: at },
    removed: false,
    temp: false,
    _ctime: at,
    _mtime: at,
  };
});

const LONG = [
  (n) => `حكاية المدينة القديمة التي لا ينام أهلها إلا حين يعود البحر إلى مكانه الأول ${n}`,
  (n) => `The Unbelievable and Entirely True Adventures of the Last Lighthouse Keeper of the North, Part ${n}`,
  (n) => `Donaudampfschifffahrtsgesellschaftskapitänswitwe ${n}`,
];
const LONG_STORY = "تبدأ الحكاية في ليلة شتاء طويلة حين يصل غريب إلى الميناء ومعه رسالة قديمة لا يعرف أحد من كتبها. ".repeat(9).trim();
const NAMED = new Set(["name", "title", "title_english", "character", "displayName", "knownFor", "subtitle", "workTitle"]);
const TOLD = new Set(["overview", "synopsis", "biography", "description"]);
const COMMON = new Set(["genres", "spoken_languages", "production_countries", "categories", "trailer"]);

/** The same thing with names far longer than any card, in Arabic and in English. */
export function longNames(value, key = "") {
  if (typeof value === "string" && NAMED.has(key)) return longName(value);
  if (typeof value === "string" && TOLD.has(key)) return LONG_STORY;
  if (Array.isArray(value)) return value.map((v) => longNames(v, key));
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, COMMON.has(k) ? v : longNames(v, k)]));
}
function longName(name) {
  const n = Number(name.match(/\d+/)?.[0] ?? name.length);
  return LONG[n % 7 === 6 ? 2 : n % 2](n);
}
const NAMES_IN = { "application/json": null, "audio/x-mpegurl": /(?<=,)[^,\n]+(?=\nhttps)|(?<=group-title=")[^"]+/g, "text/xml": /(?<=<title>)[^<]+/g };
function longAnswer(answer) {
  const names = NAMES_IN[answer.contentType];
  if (names === undefined) return answer;
  return { ...answer, body: names ? answer.body.replace(names, longName) : JSON.stringify(longNames(JSON.parse(answer.body))) };
}

/** `long`: every name and story is a very long one. */
export function fakeNetwork({ long = false } = {}) {
  const net = {
    requests: [],
    /** milliseconds to hold an answer back */
    delay: () => 0,
    /** true: the request fails like a dead connection */
    fail: () => false,
    /** answers before everything else, or null */
    extra: () => null,
    signedIn: {
      "harbor.profiles.v1": JSON.stringify({ profiles: [{ id: "p1", name: "تجربة", color: "#c33" }], activeId: "p1" }),
      "harbor.auth.p1": JSON.stringify({ authKey: "test", user: { _id: "u1", email: "" } }),
    },
    library: LIBRARY,
    route: async (req) => {
      net.requests.push(req.url);
      const wait = net.delay(req.url, req);
      if (wait) await new Promise((r) => setTimeout(r, wait).unref());
      if (net.fail(req.url, req)) return { status: 599, body: "failed" };
      const answer = (await net.extra(req.url, req)) ?? net.answer(new URL(req.url), req);
      return long ? longAnswer(answer) : answer;
    },
    answer(url, req) {
      if (url.hostname === "api.themoviedb.org") return tmdb(url);
      if (url.hostname === "api.jikan.moe") return jikan(url);
      if (url.hostname === "relations.yuna.moe") return json({ kitsu: Number(url.searchParams.get("id")), anilist: Number(url.searchParams.get("id")) });
      if (url.hostname === "image.tmdb.org" || url.hostname === "pics.test") {
        const id = url.pathname.match(/(\d+)\.(png|jpg)$/)?.[1] ?? 0;
        const tall = /\/p\d+\.|poster/.test(url.pathname);
        return { status: 200, contentType: "image/png", body: tall ? picture(id, 60, 90) : picture(id) };
      }
      if (url.hostname === "api.strem.io") {
        const body = JSON.parse(req.body ?? "{}");
        if (url.pathname.endsWith("datastoreMeta")) return json({ result: LIBRARY.map((i) => [i._id, i._mtime]) });
        if (url.pathname.endsWith("datastoreGet")) return json({ result: body.ids ? LIBRARY.filter((i) => body.ids.includes(i._id)) : LIBRARY });
        if (url.pathname.endsWith("addonCollectionGet")) return json({ result: { addons: [] } });
        return json({ result: {} });
      }
      const meta = url.hostname === "v3-cinemeta.strem.io" && url.pathname.match(/\/meta\/\w+\/tt800000(\d)\.json$/);
      if (meta) {
        const id = 900 + Number(meta[1]);
        return json({
          meta: {
            id: `tt800000${meta[1]}`,
            type: "movie",
            name: `Library ${meta[1]}`,
            poster: `https://pics.test/poster/${id}.png`,
            background: `https://pics.test/final/${id + 50}.png`,
            logo: `https://pics.test/logo/${id}.png`,
          },
        });
      }
      const addon = addons(url);
      if (addon) return addon;
      return { status: 404, contentType: "application/json", body: "{}" };
    },
  };
  return net;
}
