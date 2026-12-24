// Names keep the right size when they change while nobody can see them: in a
// row far from the screen, or on a page kept behind another one.
//
//   node tests/ui/fit-text.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { transformWithEsbuild } from "vite";
import { chromium } from "./harness.mjs";

const file = new URL("../../src/lib/fit-text.ts", import.meta.url).pathname;
const { code } = await transformWithEsbuild(readFileSync(file, "utf8"), file);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
const faults = [];
page.on("pageerror", (e) => faults.push(e.message));
await page.setContent(`<style>
  .far { content-visibility: auto; contain-intrinsic-height: auto 200px; height: 200px }
  .box { width: 200px; font-size: 20px; display: block; overflow: hidden }
  .box > span { display: block; white-space: nowrap }
</style>
<div class="far"><div class="box" id="row"><span></span></div></div>
<div id="kept"><div class="box" id="page"><span></span></div></div>
<div style="height: 6000px"></div>`);
await page.addScriptTag({ type: "module", content: `${code}\nwindow.fit = { watch, measure };` });
await page.waitForFunction(() => window.fit);

const LONG = "A name that is much longer than its box is";
const SHORT = "اسم";
await page.evaluate((name) => {
  window.fits = {};
  for (const id of ["row", "page"]) {
    const box = document.getElementById(id);
    box.firstElementChild.textContent = name;
    window.fits[id] = { box, text: box.firstElementChild, lines: 1, min: 0.5 };
    window.fit.watch(window.fits[id]);
  }
}, LONG);

const look = async () => {
  await page.waitForTimeout(400);
  return page.evaluate(() =>
    Object.values(window.fits).map(({ box, text }) => ({
      size: parseFloat(text.style.fontSize || "1"),
      cut: box.hasAttribute("data-cut"),
      over: text.scrollWidth > box.clientWidth + 1,
    })),
  );
};
const away = async (out) => {
  await page.evaluate((out) => {
    scrollTo(0, out ? 5000 : 0);
    document.getElementById("kept").style.display = out ? "none" : "";
  }, out);
  await page.waitForTimeout(200);
};
const rename = async (name) => {
  await away(true);
  await page.evaluate((name) => {
    for (const f of Object.values(window.fits)) {
      f.text.textContent = name;
      window.fit.measure(f);
    }
  }, name);
  await away(false);
  return look();
};

const small = { size: 0.6, cut: true, over: true };
assert.deepEqual(await look(), [small, small], "a long name is made smaller");
assert.deepEqual(await rename(SHORT), Array(2).fill({ size: 1, cut: false, over: false }), "a short name that comes instead has its full size");
assert.deepEqual(await rename(LONG), [small, small], "and a long one is made smaller again");
assert.deepEqual(faults, []);
await browser.close();
console.log("ok");
