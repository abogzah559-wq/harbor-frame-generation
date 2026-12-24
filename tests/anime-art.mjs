/**
 * Asks the live services for the pictures of 200 anime (the most popular ones,
 * what is on the air now, and old ones) with the code the app chooses them with,
 * and says how many get a picture that is large enough.
 *
 *   node tests/anime-art.mjs [--count=200] [--list] [--save=all.json]
 *
 * Without keys, as for a user who has entered none: TMDB and fanart.tv are only
 * asked when TMDB_KEY or FANART_KEY is set. Fails when a picture that the app
 * would draw is smaller than the place it is drawn in.
 */
import { writeFile } from "node:fs/promises";
import { createServer } from "vite";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const COUNT = Number(args.count ?? 200);
const AT_ONCE = 6;
const LISTS = [
  { name: "popular", part: 0.5, query: "sort: POPULARITY_DESC" },
  { name: "on the air", part: 0.25, query: "sort: POPULARITY_DESC, status: RELEASING" },
  { name: "old", part: 0.25, query: "sort: POPULARITY_DESC, startDate_lesser: 20000101" },
];

// What the modules expect of a window.
const keys = { tmdb: process.env.TMDB_KEY ?? "", fanart: process.env.FANART_KEY ?? "" };
const stored = new Map([["harbor.settings", JSON.stringify({ tmdbKey: keys.tmdb, fanartKey: keys.fanart })]]);
globalThis.localStorage = { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => stored.set(k, v), removeItem: (k) => stored.delete(k) };
globalThis.window = Object.assign(new EventTarget(), { location: { href: "http://localhost/", hostname: "localhost" }, localStorage });

/** The same question is not sent twice: every source is also counted by itself. */
const answers = new Map();
const ask = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const key = `${url} ${init.headers?.Range ?? ""} ${init.body ?? ""}`;
  if (!answers.has(key)) {
    const answer = (async () => {
      const res = await ask(url, init);
      return { status: res.status, headers: res.headers, body: Buffer.from(await res.arrayBuffer()) };
    })();
    answers.set(key, answer);
    const forget = () => answers.delete(key);
    answer.then((a) => (a.status === 429 || a.status >= 500) && forget(), forget);
  }
  const { status, headers, body } = await answers.get(key);
  return new Response([204, 304].includes(status) ? null : body, { status, headers });
};

const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
  logLevel: "error",
});
const { search } = await vite.ssrLoadModule("/src/lib/anime-art/search.ts");
const { SOURCES } = await vite.ssrLoadModule("/src/lib/anime-art/sources.ts");
const { CARD_PIXELS, isSharp, SLOTS } = await vite.ssrLoadModule("/src/lib/anime-art/choose.ts");
const { measured } = await vite.ssrLoadModule("/src/lib/anime-art/measure.ts");
const { findArt } = await vite.ssrLoadModule("/src/lib/anime-art/index.ts");
const { readChoice } = await vite.ssrLoadModule("/src/lib/anime-art/kept.ts");
const { animeLinks } = await vite.ssrLoadModule("/src/lib/providers/anime-links.ts");

async function titles() {
  const out = new Map();
  for (const { name, part, query } of LISTS) {
    const until = out.size + Math.round(COUNT * part);
    for (let page = 1; out.size < until; page++) {
      const body = JSON.stringify({ query: `{ Page(page: ${page}, perPage: 50) { media(type: ANIME, isAdult: false, ${query}) { id seasonYear title { romaji } } } }` });
      const res = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json" }, body });
      const media = (await res.json()).data?.Page.media ?? [];
      if (media.length === 0) break;
      for (const m of media) if (out.size < until && !out.has(m.id)) out.set(m.id, { id: `anilist:${m.id}`, name: m.title.romaji, year: m.seasonYear, list: name });
    }
  }
  return [...out.values()];
}

/** Again when a service was busy, so that this counts pictures and not refusals. */
async function searchAll(kind, id) {
  for (let round = 0; ; round++) {
    const answer = await search(kind, id, keys);
    if (answer.complete || round === 3) return answer;
    await new Promise((r) => setTimeout(r, 20_000));
  }
}

async function check(title) {
  const out = { ...title, small: [] };
  const links = await animeLinks(title.id).catch(() => null);
  for (const kind of ["poster", "backdrop"]) {
    const { picture, complete } = await searchAll(kind, title.id);
    const sharp = !!picture && isSharp(picture, SLOTS[kind]);
    const by = {};
    for (const source of SOURCES[kind].flatMap((g) => g.ask)) {
      if (!links || source.name === "ofTheSeries") continue;
      const found = await source(links, keys).catch(() => []);
      by[source.name] = found.some((p) => isSharp(p, SLOTS[kind]));
    }
    out[kind] = { picture, sharp, complete, by };
  }
  // What the app keeps and draws, looked at again: the copy for the card, which is
  // drawn at its own size when it is marked as narrow, and the backdrop.
  await Promise.all([findArt("poster", title.id), findArt("backdrop", title.id)]);
  const [poster, backdrop] = [readChoice("poster", title.id), readChoice("backdrop", title.id)];
  const [card] = await measured(poster?.card ?? poster?.url);
  const [wide] = await measured(backdrop?.url);
  out.narrow = !!poster?.narrow;
  if (card && !out.narrow && SLOTS.poster.across(card) < CARD_PIXELS) out.small.push(`card, ${card.width} x ${card.height}`);
  if (wide && !isSharp(wide, SLOTS.backdrop)) out.small.push(`backdrop, ${wide.width} x ${wide.height}`);
  if (backdrop?.url && !wide) out.small.push("a backdrop that is not there");
  return out;
}

const list = await titles();
const done = [];
let next = 0;
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    while (next < list.length) {
      done.push(await check(list[next++]));
      if (done.length % 20 === 0) process.stderr.write(`${done.length} of ${list.length}\n`);
    }
  }),
);
await vite.close();

if (args.save) await writeFile(args.save, JSON.stringify(done, null, 1));

const share = (n, of = done.length) => `${n} of ${of} (${Math.round((100 * n) / of)} %)`;
const host = (p) => new URL(p.url).hostname;
const say = (line = "") => process.stdout.write(`${line}\n`);

say(`${done.length} anime, ${keys.tmdb ? "with" : "without"} a TMDB key, ${keys.fanart ? "with" : "without"} a fanart.tv key`);
for (const kind of ["poster", "backdrop"]) {
  say(`\n${kind}: at least ${SLOTS[kind].least} px across: ${share(done.filter((d) => d[kind].sharp).length)}`);
  for (const { name } of LISTS) {
    const part = done.filter((d) => d.list === name);
    say(`  ${name}: ${share(part.filter((d) => d[kind].sharp).length, part.length)}`);
  }
  const chosen = Map.groupBy(done.filter((d) => d[kind].sharp), (d) => host(d[kind].picture));
  for (const [from, of] of chosen) say(`  taken from ${from}: ${of.length}`);
  for (const name of Object.keys(done[0][kind].by)) say(`  ${name} alone reaches it for ${share(done.filter((d) => d[kind].by[name]).length)}`);
  const left = done.filter((d) => !d[kind].sharp);
  const drawn = kind === "backdrop" ? "the blurred poster is drawn" : "its poster is drawn on cards only";
  say(`  the others, ${left.length}: ${drawn}`);
  if ("list" in args) for (const d of left) say(`    ${d.name} (${d.year ?? "?"}) ${d[kind].picture ? `${d[kind].picture.width} x ${d[kind].picture.height}` : "none"}${d[kind].complete ? "" : ", a service did not answer"}`);
}
const small = done.filter((d) => d.small.length > 0);
say(`\nNo poster at all: ${done.filter((d) => !d.poster.picture).length}`);
say(`Too small to fill a card, drawn at its own size: ${done.filter((d) => d.narrow).length}`);
say(`Drawn larger than it is: ${small.length}`);
for (const d of small) say(`  ${d.name}: ${d.small.join(", ")}`);
const unanswered = done.filter((d) => !d.poster.complete || !d.backdrop.complete).length;
if (unanswered) say(`A service did not answer for ${unanswered}`);
process.exit(small.length > 0 ? 1 : 0);
