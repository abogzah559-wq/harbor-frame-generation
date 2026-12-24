// A collection folder that was opened before shows its titles at once, on a slow
// network and on none, also after the program was closed.
//
//   pnpm build && node tests/ui/folder.mjs
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { fakeNetwork } from "./fake-network.mjs";
import { serve } from "./harness.mjs";
import { openApp } from "./tour.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const SLOW = 1500;
const server = await serve();
const browser = await chromium.launch();
const net = fakeNetwork();
const app = await openApp({ server, browser, size: [1600, 900], net });
const { page } = app;

async function folder(n) {
  await page.waitForFunction(() => {
    const card = [...document.querySelectorAll("[data-scroll-anchor] .harbor-tile")].find((e) => e.getBoundingClientRect().height > 50);
    if (!card) document.querySelector("main")?.scrollBy(0, 500);
    return !!card;
  }, null, { polling: 200, timeout: 20_000 });
  const card = page.locator("[data-scroll-anchor] .harbor-tile").nth(n);
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const at = Date.now();
  await card.click();
  await page.waitForFunction(() => [...document.querySelectorAll("main.z-30")].at(-1)?.querySelectorAll("[data-preview-anchor]").length > 3, null, { polling: "raf", timeout: 12_000 });
  return Date.now() - at;
}
async function restart() {
  await page.waitForTimeout(2500); // what was seen is saved when there is time
  net.delay = () => 0;
  net.fail = () => false;
  await page.reload();
  await page.waitForFunction(() => window.harbor?.navigate);
  await page.waitForTimeout(2500);
}

net.delay = () => SLOW;
const first = await folder(0);
assert.ok(first >= SLOW, `the first time it waits for the network (${first} ms)`);
await restart();
net.delay = () => SLOW;
const again = await folder(0);
assert.ok(again < 700, `the second time its titles are there at once (${again} ms)`);
await restart();
net.fail = (url) => !/pics\.test|image\.tmdb/.test(url);
const offline = await folder(0);
assert.ok(offline < 700, `and without a network (${offline} ms)`);
await page.waitForTimeout(8000);
assert.ok((await page.locator("main.z-30 [data-preview-anchor]").count()) > 3, "they stay when the network does not answer");
assert.deepEqual(app.errors.filter((e) => e.startsWith("pageerror")), []);
console.log(`folder: ok (first ${first} ms, again ${again} ms, offline ${offline} ms)`);
await browser.close();
server.stop();
