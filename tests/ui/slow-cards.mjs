// A page of 40 anime on a line of 2 Mbps: every card on the screen has its picture within
// two seconds, for less than two requests a card, and none stays with one that is
// enlarged. The pictures weigh what AniList's do.
//
//   pnpm build && node tests/ui/slow-cards.mjs [part]   (SHOTS=dir keeps pictures)
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import { fakeNetwork, png } from "./fake-network.mjs";
import { open, serve } from "./harness.mjs";
import { slowLine } from "./slow-line.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const only = process.argv[2] ?? "";
const TITLES = 40;
const COVER = "https://s4.anilist.co/file/anilistcdn/media/anime/cover";
/** Width of each copy, and its KB: half of them are JPEGs and half are PNGs. */
const COPIES = { small: [100, 10, 28], medium: [230, 40, 120], large: [460, 115, 410] };

const pictures = new Map();
/** A picture of that size and weight, the same every time. */
function weighing(width, height, kb, n) {
  const name = [width, height, kb, n].join();
  if (!pictures.has(name)) {
    const drawn = png(width, height, (x, y) => [(n * 47) % 200, 60 + 40 * Math.floor(y * 4), 90]);
    pictures.set(name, Buffer.concat([drawn, Buffer.alloc(kb * 1024 - drawn.length)]));
  }
  return pictures.get(name);
}
const banner = (width, kb) => weighing(width, (width * 9) / 16, kb, 1);
const cover = (size, n) => {
  const [width, ...kb] = COPIES[size];
  return weighing(width, Math.round(width * 1.42), kb[(n >> 1) % 2], n);
};
const title = (n) => ({
  id: n, idMal: n, format: n % 2 ? "TV" : "MOVIE", episodes: 12, averageScore: 80, seasonYear: 2020, genres: ["Action"], description: "A letter arrives.",
  title: { romaji: `Harbor ${n}`, english: `Harbor ${n}`, userPreferred: `Harbor ${n}`, native: null },
  coverImage: { extraLarge: `${COVER}/large/bx${n}-a.jpg`, large: `${COVER}/medium/bx${n}-a.jpg`, medium: `${COVER}/small/bx${n}-a.jpg` },
  bannerImage: null,
});
const json = (data) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });

function network() {
  const net = fakeNetwork();
  net.extra = (address, req) => {
    const own = address.match(/\/cover\/(\w+)\/bx(\d+)-a/);
    if (own) return { status: 200, contentType: "image/png", body: cover(own[1], Number(own[2])) };
    const wide = address.match(/metahub\.space\/background\/(\w+)/);
    if (wide) return { status: 200, contentType: "image/png", body: wide[1] === "small" ? banner(480, 31) : banner(1920, 850) };
    if (!address.startsWith("https://graphql.anilist.co")) return null;
    const { format } = JSON.parse(req.body).variables;
    const all = Array.from({ length: 2 * TITLES }, (_, i) => title(i + 1)).filter((t) => (format === "MOVIE") === (t.format === "MOVIE"));
    return json({ data: { Page: { media: all.slice(0, TITLES) } } });
  };
  return net;
}

/** The cards on the screen: how many, how many have a picture, and those whose picture
 *  is smaller than the card, as "natural < needed". */
const look = () => {
  const page = [...document.querySelectorAll("main")].at(-1);
  // A row hides the part of it that is out of its place: the browser knows what is seen.
  window.inSight ??= new Set();
  window.sight ??= new IntersectionObserver((all) => all.forEach((e) => window.inSight[Math.min(e.intersectionRect.width, e.intersectionRect.height) > 4 ? "add" : "delete"](e.target)));
  const cards = [...page.querySelectorAll(".harbor-poster")];
  cards.forEach((c) => window.sight.observe(c));
  const seen = cards.filter((c) => window.inSight.has(c));
  const shown = seen.map((c) => [...c.querySelectorAll("img")].filter((i) => i.complete && i.naturalWidth > 1 && Number(getComputedStyle(i).opacity) > 0.5));
  return {
    cards: seen.length,
    drawn: shown.filter((p) => p.length).length,
    soft: shown.flatMap((p, i) => {
      const [has, needs] = [Math.max(0, ...p.map((img) => img.naturalWidth)), seen[i].getBoundingClientRect().width * devicePixelRatio];
      return has < needs * 0.98 ? [`${has} < ${Math.round(needs)}`] : [];
    }),
  };
};

const server = await serve();
const browser = await chromium.launch();
let failed = 0;
const check = (ok, what, more = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${more}`);
};

/** `mbps`: what the line really carries, when the app takes it for a slow one. */
async function part(name, scale, enter, mbps = 2) {
  if (!name.includes(only)) return;
  console.log(name);
  const net = network();
  const line = await slowLine({ mbps, answer: net.route });
  const app = await open({
    server, browser, width: 1920, height: 1080, scale, context: line.context, through: line.through, route: line.route,
    settings: { tmdbKey: "" }, storage: { ...net.signedIn, "harbor.addons.seeded.v1": "1", ...(mbps > 2 && { "harbor.line-speed.v1": "200" }) },
  });
  const { page } = app;
  await page.waitForFunction(() => window.harbor?.navigate);
  await app.show({ kind: "hub" });
  const card = await enter(page);
  // Whatever the page before still asks for is not this one's.
  let quiet = 0;
  page.on("request", () => (quiet = 0));
  for (let i = 0; i < 80 && quiet < 8; i++, quiet++) await page.waitForTimeout(250);
  // How often a card changes what it shows.
  await page.evaluate(() => {
    window.changes = new Map();
    new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => {
      const box = n.nodeName === "IMG" && m.target.closest?.(".harbor-poster");
      if (box) (window.changes.get(box) ?? window.changes.set(box, new Set()).get(box)).add(n.src);
    }))).observe(document.body, { childList: true, subtree: true });
    // How much of its picture a card shows, frame by frame: never less than before.
    window.blinks = [];
    const was = new Map();
    const watch = () => {
      for (const box of window.changes.keys()) {
        const through = [...box.querySelectorAll("img")].reduce((left, i) => left * (i.complete && i.naturalWidth > 1 ? 1 - Number(getComputedStyle(i).opacity) : 1), 1);
        if (1 - through < (was.get(box) ?? 0) - 0.05) window.blinks.push(`${was.get(box).toFixed(2)} → ${(1 - through).toFixed(2)}`);
        was.set(box, 1 - through);
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  });
  line.start();
  const from = Date.now();
  await card.click();
  let whole = null;
  let now;
  let looks = 0;
  while (Date.now() - from < 20_000) {
    now = await page.evaluate(look);
    if (whole == null && now.cards >= 6 && now.drawn === now.cards) {
      whole = Date.now() - from;
      if (process.env.SHOTS) writeFileSync(`${process.env.SHOTS}/slow-cards-${name}.png`, await page.screenshot());
    }
    if (whole != null && now.soft.length === 0) break;
    await page.waitForTimeout(40);
    looks++;
  }
  const sharp = Date.now() - from;
  // One that was asked for in the moment between the last picture's arrival and its being seen here is not counted.
  const last = Math.max(...line.asked.filter((a) => a.end && a.end <= (whole ?? Infinity) && /\/cover\//.test(a.url)).map((a) => a.end));
  const requests = line.asked.filter((a) => a.at < last).length;
  check(whole != null && whole <= 2000, `all ${now.cards} cards on the screen have a picture within 2 s`, `${whole} ms`);
  check(whole != null && requests < 2 * now.cards, "for less than two requests a card", `${requests}, ${(requests / now.cards).toFixed(2)} a card`);
  check(now.soft.length === 0, "and none stays with one that is smaller than the card", now.soft.length ? now.soft.join(", ") : `${sharp} ms`);
  const most = await page.evaluate(() => Math.max(...[...window.changes.values()].map((s) => s.size)));
  check(most <= 2, "no card changes its picture more than once", `${most} pictures at most`);
  await page.waitForTimeout(500);
  const blinks = await page.evaluate(() => window.blinks);
  check(blinks.length === 0, "and none that is there goes away for a moment", blinks.slice(0, 5).join(", "));
  check(app.errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, "no script errors", app.errors.slice(0, 3).join(" | "));
  await app.close();
  line.stop();
}

const heading = (page, name) => page.getByRole("heading", { name, exact: true }).first();
async function folder(page) {
  const row = heading(page, "الأنمي");
  await page.mouse.move(900, 600);
  for (let i = 0; i < 25 && !(await row.count()); i++) {
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(150);
  }
  await row.locator('xpath=ancestor::*[.//button[contains(., "عرض الكل")]][1]').getByRole("button", { name: "عرض الكل" }).first().click();
  await page.waitForTimeout(1200);
  const card = heading(page, "الأكثر مشاهدة");
  await card.scrollIntoViewIfNeeded();
  return card;
}

await part("a folder", 1, folder);
await part("a folder at 150 percent", 1.5, folder);
// The sharp picture comes while its small copy is still fading in.
await part("a line that has become fast", 1, folder, 60);

await browser.close();
server.stop();
assert.equal(failed, 0, `${failed} checks failed`);
