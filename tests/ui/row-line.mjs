// Somebody rushes along a row to its end on a line of 2 Mbps: no card that comes into
// sight stays without its picture for more than 300 ms. With the arrows, and with a
// touchpad. The pictures weigh what TMDB's do.
//
//   pnpm build && node tests/ui/row-line.mjs [part]
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { fakeNetwork, png } from "./fake-network.mjs";
import { open, serve } from "./harness.mjs";
import { slowLine } from "./slow-line.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const only = process.argv[2] ?? "";
const PAGES = 5;
/** What TMDB's copies of a poster weigh in KB, by their width. */
const KB = { 92: 4, 154: 8, 185: 11, 300: 14, 342: 27, 500: 52, 780: 60, 1280: 180 };

const pictures = new Map();
function weighing(width, n, wide) {
  const name = [width, n % 24, wide].join();
  if (!pictures.has(name)) {
    const drawn = png(width, Math.round(wide ? (width * 9) / 16 : width * 1.5), (x, y) => [(n * 47) % 200, 60 + 40 * Math.floor(y * 4), 90]);
    pictures.set(name, Buffer.concat([drawn, Buffer.alloc(Math.max(0, (KB[width] ?? 90) * 1024 - drawn.length))]));
  }
  return pictures.get(name);
}

function network() {
  const net = fakeNetwork();
  const own = net.extra;
  net.extra = (address, req) => {
    const picture = address.match(/image\.tmdb\.org\/t\/p\/w(\d+)\/([a-z]+)(\d+)/);
    if (picture) return { status: 200, contentType: "image/png", body: weighing(Number(picture[1]), Number(picture[3]), picture[2] === "b") };
    // Every list ends.
    if (/discover\//.test(address) && Number(new URL(address).searchParams.get("page") ?? 1) > PAGES)
      return { status: 200, contentType: "application/json", body: JSON.stringify({ results: [], total_pages: PAGES }) };
    return own?.(address, req) ?? null;
  };
  return net;
}

/** Watches the cards of the marked row: how long each one is in sight without a picture. */
const watch = () => {
  const track = document.querySelector("[data-watched]");
  const seen = (window.__seen = new Map());
  const frame = (now) => {
    const box = track.getBoundingClientRect();
    [...track.children].forEach((card, i) => {
      const it = seen.get(i);
      if (it?.drawn) return;
      const r = card.getBoundingClientRect();
      if (Math.min(r.right, box.right) - Math.max(r.left, box.left) < 8) {
        if (it?.since) Object.assign(it, { empty: it.empty + now - it.since, since: 0 });
        return;
      }
      const drawn = [...card.querySelectorAll("img")].some((m) => m.complete && m.naturalWidth > 1 && Number(getComputedStyle(m).opacity) > 0.5);
      if (!it) return seen.set(i, { empty: 0, since: drawn ? 0 : now, drawn });
      if (!drawn) return void (it.since ||= now);
      Object.assign(it, { empty: it.empty + (it.since ? now - it.since : 0), since: 0, drawn });
    });
    window.__watching = requestAnimationFrame(frame);
  };
  window.__watching = requestAnimationFrame(frame);
};
const result = () => {
  cancelAnimationFrame(window.__watching);
  const all = [...window.__seen.entries()].map(([i, s]) => ({ i, ms: Math.round(s.empty + (s.since ? performance.now() - s.since : 0)) }));
  const track = document.querySelector("[data-watched]");
  return { all, cards: track.children.length, left: Math.round(track.scrollWidth - track.clientWidth - Math.abs(track.scrollLeft)) };
};

const server = await serve();
const browser = await chromium.launch();
let failed = 0;
const check = (ok, what, more = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${more}`);
};

async function part(name, go) {
  if (!name.includes(only)) return;
  const net = network();
  const line = await slowLine({ mbps: 2, answer: net.route });
  const app = await open({
    server, browser, width: 1920, height: 1080, context: line.context, through: line.through, route: line.route,
    settings: { tmdbKey: "test" }, storage: { ...net.signedIn, "harbor.addons.seeded.v1": "1", "harbor.line-speed.v1": "240" },
  });
  const { page } = app;
  await page.waitForFunction(() => window.harbor?.navigate);
  await app.show({ kind: "hub" });
  const heading = (text) => page.getByRole("heading", { name: text, exact: true }).first();
  const row = heading("التصنيفات");
  await page.mouse.move(900, 600);
  for (let i = 0; i < 25 && !(await row.count()); i++) {
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(150);
  }
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  line.start();
  await row.locator("xpath=ancestor::*[.//*[contains(@class,'harbor-row-track')]][1]").locator(".harbor-tile").first().click();
  // The page as it is once its first pictures are there.
  await page.waitForFunction(() => [...document.querySelectorAll("main")].at(-1).querySelectorAll(".harbor-row-track .harbor-poster img").length > 8, null, { timeout: 30_000 });
  await page.waitForTimeout(6000);
  const track = page.locator("main").last().locator(".harbor-row-track").first();
  await track.evaluate((el) => el.setAttribute("data-watched", ""));
  await track.scrollIntoViewIfNeeded();
  const box = await track.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 120);
  await page.evaluate(watch);
  await go(page, track);
  await page.waitForTimeout(1500);
  const { all, cards, left } = await page.evaluate(result);
  const late = all.filter((c) => c.ms > 300);
  check(all.length > (PAGES - 1) * 20 && left < 4, `${name}: the row was seen to its end`, `${all.length} of ${cards} cards, ${left} px left`);
  const unseen = Array.from({ length: cards }, (_, i) => i).filter((i) => !all.some((c) => c.i === i));
  check(unseen.length === 0, `${name}: it passed all of them`, unseen.length ? `not ${unseen.join(" ")}` : "");
  check(late.length === 0, `${name}: no card is without its picture for more than 300 ms`, `${late.length} of ${all.length} were, the longest ${Math.max(...all.map((c) => c.ms))} ms${late.length ? `, first: card ${late[0].i}` : ""}`);
  check(app.errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, `${name}: no script errors`, app.errors.slice(0, 2).join(" | "));
  await app.close();
  line.stop();
}

const atEnd = (track) => track.evaluate((el) => el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft) < 4);
/** The end of the row for good: no page follows. */
async function toTheEnd(track, move) {
  for (let still = 0, i = 0; still < 8 && i < 600; i++) {
    still = (await atEnd(track)) ? still + 1 : 0;
    await move();
  }
}

await part("arrows", async (page, track) => {
  const next = track.locator("xpath=..").getByRole("button", { name: "التالي" });
  await toTheEnd(track, async () => {
    await next.click({ force: true, timeout: 400 }).catch(() => {});
    await page.waitForTimeout(420);
  });
});
await part("touchpad", async (page, track) => {
  // The row runs to the left.
  await toTheEnd(track, async () => {
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(-50, 0);
      await page.waitForTimeout(12);
    }
  });
});

await browser.close();
server.stop?.();
assert.equal(failed, 0, `${failed} checks failed`);
