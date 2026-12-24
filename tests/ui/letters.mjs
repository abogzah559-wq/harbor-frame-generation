// Only titles are written in the long letter forms of Thmanyah. A subtitle, a
// story, a label and a field get its plain letters: the words below are as wide
// in a subtitle as with no font feature at all.
//
//   pnpm build && node tests/ui/letters.mjs [folder for screenshots]
import assert from "node:assert/strict";
import { join } from "node:path";
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const WORDS = ["فرانك", "ريجان", "كانت", "ممتع", "فرانك ريجان كانت ممتعة"];
const shots = process.argv[2];
const app = await open({ route: fakeNetwork().route, settings: { tmdbKey: "t", subFontFamily: "thmanyah" } });
const { page } = app;
await app.goto("settings");
await page.evaluate(() => document.fonts.load('40px "Thmanyah"', "سـ"));
const real = await page.evaluate(() => [...document.fonts].some((f) => /thmanyah/i.test(f.family) && f.status === "loaded"));

/** Widths of the words in a copy of `[data-subtitle]` put where a title would stretch them. */
const widths = await page.evaluate((words) => {
  const title = document.createElement("h1");
  title.className = "page-title font-display title-long";
  title.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;letter-spacing:0";
  document.body.append(title);
  const width = (word, set) => {
    const box = document.createElement("span");
    set(box);
    const text = box.appendChild(document.createElement("span"));
    text.style.cssText = "font-family:Thmanyah;font-size:100px;font-weight:400"; // not "font": it switches the features off
    text.textContent = word;
    title.append(box);
    const w = text.getBoundingClientRect().width;
    box.remove();
    return w;
  };
  const found = words.map((word) => ({
    word,
    subtitle: width(word, (b) => b.setAttribute("data-subtitle", "")),
    plain: width(word, (b) => (b.style.fontFeatureSettings = "normal")),
    long: width(word, () => {}),
  }));
  title.remove();
  return found;
}, WORDS);
for (const w of widths) {
  console.log(`${w.word}: subtitle ${w.subtitle.toFixed(1)}, plain ${w.plain.toFixed(1)}, title ${w.long.toFixed(1)}`);
  assert.equal(w.subtitle, w.plain, `"${w.word}" is stretched in a subtitle`);
}
if (real) assert.ok(widths.some((w) => w.long > w.plain + 1), "the long forms are not in this font: nothing was tested");
else console.log("the packed font is not here: only the rules were tested, not the letters");

/** Everything on a screen that is written with a font feature, but is not a title. */
const stretched = () =>
  page.evaluate(() => {
    const out = new Set();
    for (const el of document.querySelectorAll("body *")) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && /[\u0600-\u06ff]/.test(n.nodeValue))) continue;
      if (getComputedStyle(el).fontFeatureSettings === "normal") continue;
      if (!el.closest(".title-long, .page-title, .section-title, h1.font-display, h2.font-display, h3.font-display")) out.add(el.textContent.trim().slice(0, 40));
    }
    for (const el of document.querySelectorAll("input, textarea, select, p, li, [role=menuitem], [role=option]"))
      if (getComputedStyle(el).fontFeatureSettings !== "normal" && !el.closest("[data-subtitle]")) out.add(`<${el.tagName.toLowerCase()}> ${(el.textContent || el.placeholder || "").trim().slice(0, 40)}`);
    return [...out];
  });
for (const view of ["home", "movies", "discover", "library", "addons", "live", "settings"]) {
  await app.goto(view);
  await page.waitForTimeout(600);
  assert.deepEqual(await stretched(), [], `drawn out on ${view}`);
  if (shots) await page.screenshot({ path: join(shots, `letters-${view}.png`) });
}
console.log("ok: only titles are drawn out");
await app.close();
