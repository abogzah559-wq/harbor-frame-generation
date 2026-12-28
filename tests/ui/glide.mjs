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

// The same for what is not a picture: an icon in a button, a button something comes over
// under the mouse, a field.
const settled = () => page.waitForTimeout(1200);
await page.reload();
await page.waitForFunction(() => document.querySelectorAll('[data-scroll-anchor^="row:"]').length > 5, null, { timeout: 20_000 });
await page.waitForTimeout(2000);
await page.mouse.move(800, 500);
const place = "position:fixed;left:740px;top:440px;width:120px;height:120px;z-index:50";
const put = (html) =>
  page.evaluate((html) => {
    document.querySelector("#try")?.remove();
    const box = document.createElement("div");
    box.id = "try";
    box.innerHTML = html;
    document.querySelector("main").append(box);
    window.__clicks = 0;
    box.querySelector("[data-try]").addEventListener("click", () => window.__clicks++);
  }, html);
const things = {
  "an icon in a button": `<button data-try style="${place}"><svg width="120" height="120"><path d="M0 0h120v120H0z"/></svg></button>`,
  "a button with something over it": `<style>.over{display:none}[data-try]:hover .over{display:block}</style><button data-try style="${place}"><i style="position:absolute;inset:0"></i><b class="over" style="position:absolute;inset:0"></b></button>`,
  "a field": `<input data-try style="${place}">`,
};
for (const [name, html] of Object.entries(things)) {
  await put(html);
  for (let go = 0; go < 4; go++) {
    await page.evaluate(() => ((window.__clicks = 0), document.activeElement?.blur()));
    await roll(4, at);
    await page.mouse.down();
    await page.waitForTimeout(50);
    await page.mouse.up();
    await page.waitForTimeout(120);
    const got = await page.evaluate(() => [window.__clicks, document.activeElement === document.querySelector("[data-try]")]);
    assert.deepEqual(got, [1, true], `${name} is pressed once and has the focus`);
    await settled();
  }
}
// A click that moves the focus on, let go in the same moment: it stays where the click put it.
await put(`<button data-try style="${place}">x</button><input id="after" style="position:fixed;left:900px;top:440px;z-index:50">`);
await page.evaluate(() => document.querySelector("[data-try]").addEventListener("click", () => document.querySelector("#after").focus()));
await roll(4, at);
await page.mouse.down();
await page.mouse.up();
await page.waitForTimeout(200);
assert.deepEqual(await page.evaluate(() => [window.__clicks, document.activeElement.id]), [1, "after"], "the focus stays where the click has put it");
await settled();
// A button that is off is no button, nor is it the card around it.
await put(`<div data-try style="${place}"><button disabled style="width:100%;height:100%">x</button></div>`);
await roll(4, at);
await page.mouse.down();
await page.waitForTimeout(50);
await page.mouse.up();
await page.waitForTimeout(200);
assert.equal(await page.evaluate(() => window.__clicks), 0, "a press on a button that is off does nothing");
await settled();
await page.evaluate(() => (document.querySelector("#try").remove(), document.activeElement?.blur()));
console.log("ok what is pressed");

// Sideways over a row while the page glides, in one gesture as a touchpad has it.
{
  await page.evaluate(() => (document.querySelector("main").scrollTop = 1500));
  await settled();
  const cdp = await page.context().newCDPSession(page);
  const spot = await page.evaluate(() => {
    const row = [...document.querySelectorAll(".harbor-row-track")].find((r) => { const b = r.getBoundingClientRect(); return b.top > 250 && b.bottom < innerHeight && r.scrollWidth > r.clientWidth + 1500; });
    window.__row = row;
    const b = row?.getBoundingClientRect();
    return b && [b.left + b.width / 2, b.top + b.height / 2];
  });
  assert.ok(spot, "there is a row to push");
  await page.mouse.move(...spot);
  const pushed = async (glides) => {
    await page.evaluate(() => (window.__row.scrollLeft = 0));
    await page.waitForTimeout(600);
    // Up and down again: the page glides and the row stays under the mouse.
    if (glides) for (const dy of [120, -120]) await page.mouse.wheel(0, dy);
    await cdp.send("Input.synthesizeScrollGesture", { x: spot[0], y: spot[1], xDistance: 500, yDistance: 0, speed: 1500, gestureSourceType: "mouse" });
    await page.waitForTimeout(700);
    return page.evaluate(() => Math.abs(window.__row.scrollLeft));
  };
  const [rests, glides] = [await pushed(false), await pushed(true)];
  assert.ok(rests > 200, `the row moves: ${rests} px`);
  assert.ok(glides > rests * 0.6, `and while the page glides too: ${glides} px`);
  console.log("ok sideways");
}

// Keys, small steps and a mouse that goes to something, while it glides.
await page.evaluate(() => (document.querySelector("main").scrollTop = 1500));
await settled();
await roll(4, at);
await page.keyboard.press("Home");
await settled();
assert.equal(await at(), 0, "Home goes to the top");
await roll(4, at);
await page.keyboard.press("End");
await page.waitForTimeout(2500);
assert.ok(await page.evaluate(() => { const m = document.querySelector("main"); return m.scrollTop + m.clientHeight > m.scrollHeight - 5; }), "End goes to the end");
await page.keyboard.press("Home");
await settled();
await page.evaluate(() => (document.querySelector("main").scrollTop = 1500));
await settled();
const start = await at();
let asked = 0;
for (const dy of [120, 90, 60, 45, 30, 22, 16, 12, 8, 6, 4, 2]) {
  await page.mouse.wheel(0, dy);
  asked += dy;
  await page.waitForTimeout(16);
}
await settled();
assert.ok(Math.abs((await at()) - start - asked) < 12, `every step counts: ${(await at()) - start} of ${asked} px`);
await roll(5, at);
await page.mouse.move(860, 500);
await page.waitForTimeout(30);
assert.equal(await page.evaluate(() => [...document.body.children].some((e) => e.style.zIndex === "2147483647" && e.style.display !== "none")), false, "a mouse on its way is not held up");
await settled();
console.log("ok keys and steps");

assert.deepEqual((app.errors ?? []).filter((e) => !/Failed to load resource/.test(e)), [], "no script errors");
await browser.close();
process.exit(0);
