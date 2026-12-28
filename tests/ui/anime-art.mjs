// Opens the anime page, the page of a title and the anime collections with real
// pictures, and fails when a picture is drawn larger than it is. Only a backdrop
// of 1920 px, the least that is taken, may fill a larger window.
//
//   pnpm build && node tests/ui/anime-art.mjs [--shots=<dir>] [--size=2560x1440] [--scale=1.5]
//
// Pictures and lists come from the live services through the cache of
// harness.mjs. MyAnimeList's lists are answered from AniList's most popular, so
// the page is full where Jikan cannot be reached.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { cachedFetch, open } from "./harness.mjs";

const arg = (name, or) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? or;
const [width, height] = arg("size", "2560x1440").split("x").map(Number);
const scale = Number(arg("scale", "1.5"));
const shots = arg("shots");
if (shots) await mkdir(shots, { recursive: true });

/** Posters that are too small for a card: they are drawn at their own size. */
const NARROW = [185, 186];
const FIELDS = "idMal seasonYear averageScore popularity episodes title { romaji english } coverImage { extraLarge }";
/** AniList's titles in the words of Jikan. */
async function popular(page) {
  const query = `{
    narrow: Page { media(id_in: [${NARROW}]) { ${FIELDS} } }
    Page(page: ${page}, perPage: 25) { media(type: ANIME, isAdult: false, format: TV, sort: POPULARITY_DESC) { ${FIELDS} } }
  }`;
  const answer = await cachedFetch({ url: "https://graphql.anilist.co", method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) });
  const { data } = JSON.parse(answer.body.toString());
  return [...data.narrow.media, ...data.Page.media].filter((m) => m.idMal).map((m, i) => ({
    mal_id: m.idMal, title: m.title.romaji, title_english: m.title.english, type: "TV", episodes: m.episodes, year: m.seasonYear,
    score: m.averageScore / 10, scored_by: 90_000, members: m.popularity, popularity: i, genres: [],
    images: { jpg: { large_image_url: m.coverImage.extraLarge } },
  }));
}
async function route({ url }) {
  const { hostname, searchParams } = new URL(url);
  if (hostname !== "api.jikan.moe") return null;
  const data = await popular(Number(searchParams.get("page") ?? 1));
  return { status: 200, contentType: "application/json", body: JSON.stringify({ data, pagination: { has_next_page: false } }) };
}

/** Every picture in view that is drawn with more pixels than it has. Those out
 *  of focus on purpose do not count. */
function enlarged() {
  const seen = { pictures: 0, soft: [] };
  for (const img of document.images) {
    const r = img.getBoundingClientRect();
    if (!img.naturalWidth || r.width < 100 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    if (!img.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    let blurred = false;
    for (let el = img; el && !blurred; el = el.parentElement) blurred = getComputedStyle(el).filter.includes("blur");
    if (blurred) continue;
    seen.pictures++;
    // Laid out, not on screen: a card that grows under the mouse is no larger.
    const [w, h] = [img.offsetWidth * devicePixelRatio, img.offsetHeight * devicePixelRatio];
    const fits = getComputedStyle(img).objectFit === "contain" ? Math.min : Math.max;
    const factor = fits(w / img.naturalWidth, h / img.naturalHeight);
    seen.soft.push({ factor: Number(factor.toFixed(2)), width: img.naturalWidth, natural: `${img.naturalWidth}x${img.naturalHeight}`, drawn: `${Math.round(w)}x${Math.round(h)}`, src: (img.dataset.src ?? img.currentSrc).slice(0, 90), alt: img.alt.slice(0, 40) });
  }
  // A twentieth larger than it is: nobody sees that (lib/image-cache/tmdb-size.ts).
  seen.soft = seen.soft.filter((s) => s.factor > 1.054 && s.width < 1910);
  return seen;
}

const app = await open({ width: width / scale, height: height / scale, scale, route, steady: true });
let bad = 0;
const pause = (ms) => app.page.waitForTimeout(ms);
async function look(name, least = 1) {
  await pause(6000);
  if (shots) await app.page.screenshot({ path: join(shots, `${name}.png`) });
  const { pictures, soft } = await app.page.evaluate(enlarged);
  bad += soft.length;
  console.log(`${soft.length || pictures < least ? "✗" : "✓"} ${name}: ${pictures} pictures in view, ${soft.length} drawn larger than they are`);
  for (const s of soft) console.log(`    x${s.factor} ${s.natural} as ${s.drawn} ${s.alt} ${s.src}`);
  if (pictures < least) bad++;
}
const scroll = (by) => app.page.mouse.move(600, 500).then(() => app.page.mouse.wheel(0, by));

await app.goto("home");
assert.ok(await app.show({ kind: "anime" }));
await look("anime-top");
await scroll(1100);
await look("anime-rows");
await scroll(1100);
await look("anime-rows-2");
// Now they come from memory, and after that from the disk.
for (const again of ["memory", "disk"]) {
  if (again === "disk") await app.page.reload();
  else await app.show({ kind: "home" });
  await pause(1500);
  assert.ok(await app.show({ kind: "anime" }));
  await pause(1500);
  await scroll(1100);
  await look(`anime-rows-from-${again}`);
}
const TITLES = {
  "title-popular": { id: "kitsu:7442", type: "series", name: "Attack on Titan" },
  "title-later-season": { id: "anilist:21459", type: "series", name: "My Hero Academia" },
  "title-old": { id: "kitsu:1", type: "series", name: "Cowboy Bebop" },
  // 1680 and 1280 pixels: drawn at their own size, on one side.
  "title-part": { id: "mal:12115", type: "movie", name: "Berserk: Ougon Jidai-hen III - Kourin" },
  "title-part-small": { id: "mal:63431", type: "series", name: "Tsuihou Sareta Cheat Fuyo Majutsushi" },
  // No backdrop anywhere is large enough: the poster stands in, sharp.
  "title-without-backdrop": { id: "anilist:138416", type: "series", name: "Blue Archive" },
};
for (const [name, meta] of Object.entries(TITLES)) {
  await app.goto("home");
  assert.ok(await app.show({ kind: "meta", meta }));
  await look(name);
}
await app.goto("home");
assert.ok(await app.show({ kind: "hub" }));
for (const [name, row, folder] of [["collections", "الأنمي", "الأكثر مشاهدة"], ["collections-moods", "مزاج الأنمي", "فانتازيا حضرية"], ["collections-decades", "من كل جيل", "أنمي الثمانينيات"]]) {
  const title = app.page.getByRole("heading", { name: row, exact: true });
  for (let i = 0; i < 20 && !(await title.count()); i++) {
    await scroll(900);
    await pause(200);
  }
  await title.locator('xpath=ancestor::*[.//button[contains(., "عرض الكل")]][1]').getByRole("button", { name: "عرض الكل" }).first().click();
  await app.page.getByRole("heading", { name: folder, exact: true }).first().scrollIntoViewIfNeeded();
  await look(name);
  await app.page.locator("main .btn-icon").first().click();
}
await app.close();
console.log(bad ? `${bad} problems` : "every picture is at least as large as it is drawn");
process.exit(bad ? 1 : 0);
