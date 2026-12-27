// While the page glides the cards under the mouse stay as they are; a press stops
// it and counts for what is there, once; the wheel goes on; and once the page
// rests, the card under the mouse comes forward again.
//
//   pnpm build && node tests/ui/glide.mjs
import { strict as assert } from "node:assert";
import { fakeNetwork } from "./fake-network.mjs";
import { chromium, serve } from "./harness.mjs";
import { openApp } from "./tour.mjs";

const server = await serve();
const browser = await chromium.launch();
const app = await openApp({ server, browser, size: [1600, 900], net: fakeNetwork() });
const { page } = app;
await page.waitForFunction(() => document.querySelectorAll('[data-scroll-anchor^="row:"]').length > 5, null, { timeout: 20_000 });
await page.waitForTimeout(2500);

const at = () => page.evaluate(() => document.querySelector("main").scrollTop);
const under = () => page.evaluate(() => { const all = document.querySelectorAll(":hover"); return !!all[all.length - 1]?.closest(".harbor-row-track > *"); });
/** Rolls the wheel, and looks at the page 25 times on the way. */
const roll = async (notches, look) => {
  const seen = [];
  for (let i = 0; i < notches; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(40);
    seen.push(await look());
  }
  return seen;
};

/** A place that has a card under the mouse when the page rests there. */
const onCard = async () => {
  const spot = await page.evaluate(() => {
    for (const card of document.querySelectorAll(".harbor-row-track > *")) {
      const r = card.getBoundingClientRect();
      const [x, y] = [r.left + r.width / 2, r.top + r.height * 0.4];
      if (y > 250 && y < innerHeight - 200 && x > 300 && x < innerWidth - 300 && card.contains(document.elementFromPoint(x, y))) return [x, y];
    }
    return null;
  });
  assert.ok(spot, "there is a card to point at");
  await page.mouse.move(...spot);
  await page.waitForTimeout(250);
};

await page.evaluate(() => addEventListener("pointermove", (e) => (window.__at = [e.clientX, e.clientY]), true));
await page.mouse.move(800, 500);
await roll(5, at);
await page.waitForTimeout(1200);
await onCard();
assert.equal(await under(), true, "a card is under the mouse at rest");

// Gliding: no card comes forward, however many pass.
const from = await at();
const hovered = await roll(20, under);
assert.ok((await at()) - from > 1200, `the wheel is heard all the way: ${(await at()) - from} px`);
assert.deepEqual(hovered.slice(3).filter(Boolean), [], "no card comes forward while the page glides");
await page.waitForTimeout(1300);
const rested = await at();
await page.waitForTimeout(300);
assert.equal(await at(), rested, "it comes to rest");
assert.equal(await page.evaluate(() => [...document.body.children].some((e) => e.style.position === "fixed" && e.style.zIndex === "2147483647" && e.style.display !== "none")), false, "nothing lies over the page at rest");
await onCard();
assert.equal(await under(), true, "the card under the mouse is found again");
console.log("ok glide");

// A press while it glides.
await page.evaluate(() => {
  window.__presses = [];
  document.addEventListener("click", (e) => { window.__presses.push({ card: !!e.target.closest?.(".harbor-row-track > *"), target: e.target.tagName }); e.preventDefault(); e.stopPropagation(); }, { capture: true });
});
const spot = await page.evaluate(() => window.__at);
let hit = 0;
for (let go = 0; go < 14 && hit < 3; go++) {
  await roll(6, at);
  const moving = await at();
  await page.mouse.down();
  const stopped = await at();
  await page.waitForTimeout(60);
  await page.mouse.up();
  await page.waitForTimeout(500);
  assert.ok(Math.abs((await at()) - stopped) < 2, `the page stays where it was held: ${stopped} ${await at()}`);
  assert.ok(stopped >= moving, "and did not leap back");
  const presses = await page.evaluate(() => window.__presses.splice(0));
  const card = await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".harbor-row-track > *"), spot);
  assert.deepEqual(presses.map((p) => p.card), [card], `one press is one click, on what is there: ${JSON.stringify(presses)}`);
  if (card) hit++;
  await page.waitForTimeout(400);
  if ((await at()) > 5000) await page.evaluate(() => (document.querySelector("main").scrollTop = 300));
}
assert.equal(hit, 3, "three of them were on cards");
console.log("ok press");

assert.deepEqual((app.errors ?? []).filter((e) => !/Failed to load resource/.test(e)), [], "no script errors");
await browser.close();
process.exit(0);
