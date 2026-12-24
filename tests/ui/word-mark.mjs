// The program's name beside the boat is «هاربور», drawn out, in every layout that
// has room for a name. The Latin one is for outside of the window only.
//
//   node tests/ui/word-mark.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fakeNetwork } from "./fake-network.mjs";
import { open, serve } from "./harness.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");

/** One theme for every layout with a name in it. */
const THEMES = ["nord", "crunch", "tokyo-night", "dracula", "forest", "velvet"];
/** And those with the boat alone. */
const BOAT_ALONE = ["noir", "aurora", "stremio", "minui"];

/** Runs in the page. */
const look = () => {
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
  const marks = [...document.querySelectorAll("span")].filter((e) => e.textContent === "هاربور" && !e.parentElement.closest("span")?.textContent.startsWith("هاربور") && seen(e));
  const latin = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (/harbor/i.test(n.data) && !n.parentElement.closest("style, script") && seen(n.parentElement)) latin.push(n.data.trim());
  return {
    latin,
    marks: marks.map((e) => {
      const dash = e.querySelector("i[data-kashida]");
      return { font: getComputedStyle(e).fontFamily, spacing: getComputedStyle(e).letterSpacing, drawnOut: !!dash && getComputedStyle(dash, "::before").content !== "none", before: dash?.previousSibling?.textContent };
    }),
  };
};

const server = await serve();
const browser = await chromium.launch();
let failed = 0;
async function test(name, settings, check) {
  const net = fakeNetwork();
  const app = await open({ server, browser, width: 1280, height: 800, route: net.route, storage: net.signedIn, settings: { tmdbKey: "test", ...settings } });
  try {
    await app.page.waitForFunction(() => window.harbor?.navigate);
    await app.page.waitForTimeout(1800);
    const { latin, marks } = await app.page.evaluate(look);
    assert.deepEqual(latin, []);
    check(marks);
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message.split("\n").slice(0, 10).join("\n     ")}`);
  } finally {
    await app.close();
  }
}
const drawnOut = (yes) => (marks) => {
  assert.equal(marks.length, 1, `the name is there ${marks.length} times`);
  assert.equal(marks[0].drawnOut, yes, yes ? "the name is not drawn out" : "the name is drawn out in a font without that letter");
  assert.equal(marks[0].spacing, "normal", "space between the letters tears an Arabic word apart");
  if (yes) assert.equal(marks[0].before, "ه", "it is drawn out in the wrong place");
};

for (const preset of THEMES) await test(preset, { theme: { preset, fontPair: "thmanyah" } }, drawnOut(true));
for (const preset of BOAT_ALONE) await test(`${preset}, the boat alone`, { theme: { preset } }, (marks) => assert.equal(marks.length, 0));
await test("another font", { theme: { preset: "nord", fontPair: "plex" } }, drawnOut(false));
await test("without the long letters", { titleKashida: false, theme: { preset: "nord", fontPair: "thmanyah" } }, drawnOut(false));

await browser.close();
server.stop();
console.log(failed ? `${failed} faults` : "no faults");
process.exit(failed ? 1 : 0);
