// A list that goes on ("view all"): its title stands still while it loads, the
// next page is asked for before the end is in sight, and a page that did not
// come is asked for again by itself, without the viewer doing anything.
//
//   pnpm build && node tests/ui/lists.mjs
import { strict as assert } from "node:assert";
import { fakeNetwork } from "./fake-network.mjs";
import { chromium, serve } from "./harness.mjs";
import { openApp } from "./tour.mjs";

const server = await serve();
const browser = await chromium.launch();
const net = fakeNetwork();
const app = await openApp({ server, browser, size: [1600, 900], net });
const { page } = app;
await page.waitForFunction(() => document.querySelector('[data-scroll-anchor^="row:"] h3 button'), null, { timeout: 20_000 });
await page.waitForTimeout(2500);

net.delay = (u) => (/api\.themoviedb/.test(u) ? 1200 : 0);
await page.evaluate(() => {
  window.__tops = new Set();
  const look = () => {
    const main = [...document.querySelectorAll("main.z-30")].at(-1);
    const title = main?.querySelector("h1");
    // Its place in the page: it comes to rest there when the page opens.
    let top = 0;
    for (let el = title; el && el !== main; el = el.offsetParent) top += el.offsetTop;
    if (title) window.__tops.add(top);
    requestAnimationFrame(look);
  };
  look();
});
await page.locator('[data-scroll-anchor^="row:"] h3 button').first().click();
const list = page.locator("main.z-30").last();
const cards = () => list.locator("[data-preview-anchor]").count();
await page.waitForFunction(() => [...document.querySelectorAll("main.z-30")].at(-1)?.querySelectorAll("[data-preview-anchor]").length > 10, null, { timeout: 15_000 });
await page.waitForTimeout(1500);
const tops = await page.evaluate(() => [...window.__tops]);
assert.equal(tops.length, 1, `the title stands still while the list comes: ${tops}`);

const left = () => list.evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight));
let had = await cards();
let ahead = null;
for (let i = 0; i < 60 && ahead === null; i++) {
  const before = net.requests.length;
  const now = await left();
  await list.evaluate((el) => el.scrollBy(0, 60));
  await page.waitForTimeout(60);
  if (net.requests.slice(before).some((u) => /[?&]page=\d/.test(u))) ahead = now;
}
assert.ok(ahead > 500, `the next page is asked for ahead: ${ahead} px before the end`);

net.delay = () => 0;
let refused = 0;
net.fail = (u) => /[?&]page=([3-9]|\d\d)/.test(u) && !!++refused;
for (let i = 0; i < 12; i++) {
  await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.waitForTimeout(250);
}
await page.waitForTimeout(8000);
had = await cards();
assert.ok(refused > 0, "a further page was refused");
net.fail = () => false;
await page.waitForFunction((had) => [...document.querySelectorAll("main.z-30")].at(-1).querySelectorAll("[data-preview-anchor]").length > had, had, { timeout: 40_000 });
assert.deepEqual(app.errors.filter((e) => e.startsWith("pageerror")), []);
console.log(`lists: ok (asked ${ahead} px ahead, went on from ${had} titles to ${await cards()})`);
await browser.close();
server.stop();
