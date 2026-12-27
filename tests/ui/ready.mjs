// Collections are there when they are opened: made ready in quiet moments, asked for as
// soon as the mouse is on one, and drawn from what was kept the last time.
//
//   pnpm build && node tests/ui/ready.mjs
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { fakeNetwork } from "./fake-network.mjs";
import { open, serve } from "./harness.mjs";
import { slowLine } from "./slow-line.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const server = await serve();
const browser = await chromium.launch();
let failed = 0;
const check = (ok, what, more = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${more}`);
};

const net = fakeNetwork();
const line = await slowLine({ mbps: 2, answer: net.route });
const app = await open({
  server, browser, width: 1920, height: 1080, context: line.context, through: line.through, route: line.route,
  settings: { tmdbKey: "test" }, storage: { ...net.signedIn, "harbor.addons.seeded.v1": "1", "harbor.line-speed.v1": "9000" },
});
const { page } = app;
await page.waitForFunction(() => window.harbor?.navigate);
const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("harbor.pages.v1") ?? "[]").map(([id]) => id));
const lists = () => net.requests.filter((u) => /discover\//.test(u)).length;

// A cover takes its time here: only the app itself can keep one of its host's.
// Nothing is made ready while the front page gets its own.
await page.waitForTimeout(9000);
const early = lists();
await page.waitForTimeout(56_000);
const ready = await kept();
const folders = ready.filter((id) => !/collection:\d+$/.test(id));
check(folders.length >= 6, "collections are made ready in quiet moments", `${folders.length} lists after a minute, ${lists() - early} asked for`);

// Opened for the first time, on a slow line.
await app.show({ kind: "hub" });
const presets = await page.evaluate(() => fetch("/nuvio/presets.json").then((r) => r.json()));
const has = (folder) => ready.some((id) => id.includes(`:${folder.id}:`));
const row = presets.find((r) => r.folders.slice(0, 8).filter(has).length >= 2);
assert.ok(row, "a row with ready collections");
const heading = page.getByRole("heading", { name: row.title, exact: true }).first();
await page.mouse.move(900, 600);
const reach = async (h) => {
  for (let i = 0; i < 40 && !(await h.count()); i++) {
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(150);
  }
  await h.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
};
const tiles = (h) => h.locator("xpath=ancestor::*[.//*[contains(@class,'harbor-row-track')]][1]").locator(".harbor-tile");
const cards = () => [...document.querySelectorAll("main")].at(-1).querySelectorAll(".harbor-poster").length;
const open1 = async (tile, wait) => {
  const from = Date.now();
  await tile.click();
  await page.waitForFunction(`(${cards})() >= 6 && !!document.querySelector("main .harbor-poster")`, null, { timeout: 20_000, polling: 16 });
  const ms = Date.now() - from;
  await page.waitForTimeout(wait);
  return ms;
};
await reach(heading);
line.start();
const at = row.folders.findIndex(has);
const first = await open1(tiles(heading).nth(at), 3000);
check(first < 450, "one that was made ready has its titles at once, on 2 Mbps", `${first} ms`);

// One that nobody made ready: pointed at, then pressed.
await app.show({ kind: "home" });
await page.waitForTimeout(500);
await app.show({ kind: "hub" });
// The last ones: the app may have got to the others by now.
const other = presets.findLast((r) => r.folders.length > 4 && r.folders.slice(0, 5).every((f) => !has(f)) && r.folders[1].sources?.[0]?.provider === "tmdb" && r.folders[1].sources[0].tmdbSourceType === "DISCOVER");
check(!!other, "there is one that nobody made ready");
if (other) {
  const there = page.getByRole("heading", { name: other.title, exact: true }).first();
  await reach(there);
  const before = lists();
  await tiles(there).nth(1).hover();
  await page.waitForTimeout(450);
  check(lists() > before, "the mouse on a collection asks for its list", `${lists() - before}`);
  const ms = await open1(tiles(there).nth(1), 500);
  check(ms < 450, "and it is there when it is pressed", `${ms} ms`);
}

check(app.errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, "no script errors", app.errors.slice(0, 2).join(" | "));
await app.close();
line.stop();
await browser.close();
server.stop?.();
assert.equal(failed, 0, `${failed} checks failed`);
