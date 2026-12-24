// The seasons and episodes of an anime page: one menu like that of any series,
// the seasons in order with their parts, films, specials and related series
// apart, nothing twice, and the same from whichever id the page was opened.
//
//   node tests/ui/anime-seasons.mjs
import assert from "node:assert/strict";
import { CHARACTERS, SHOW, entryOf, fakeAnime } from "./fake-anime.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const SEASONS = ["الموسم 1", "الموسم 2", "الموسم 3 · الجزء 1", "الموسم 3 · الجزء 2", "الموسم الأخير · الجزء 1", "الموسم الأخير · الجزء 2"];
const EXTRAS = ["أوفا", "فيلم"];
const net = fakeNetwork();
net.extra = fakeAnime();
const app = await open({ width: 1280, height: 720, route: net.route, settings: { tmdbKey: "k", episodeLayout: "list" }, storage: net.signedIn });
const { page } = app;
const box = page.locator("[data-anime-episodes]:visible");
const button = box.locator("button[aria-expanded]").last();
const rows = page.locator("[data-season-menu] button");
const show = async (meta, label) => {
  // The page before can show a season of the same name.
  await app.show({ kind: "home" });
  await box.waitFor({ state: "hidden" });
  assert.ok(await app.show({ kind: "meta", meta }));
  await button.filter({ hasText: label }).waitFor({ timeout: 10_000 });
  // A menu closes when the page moves: let the section come in, then bring its
  // button to the middle.
  await button.evaluate(async (el) => {
    const coming = el.closest(".harbor-fade-in-up").getAnimations();
    await Promise.all(coming.map((a) => a.finished));
    el.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
};
/** What the open menu says, without its numbers of episodes and years. */
const listed = async () => (await rows.locator("[data-season-name]").allInnerTexts()).map((x) => x.trim());
const titles = async () => (await box.innerText()).match(/Chapter \d+-\d+|الحلقة \d+/g);

try {
  await page.waitForFunction(() => window.harbor?.navigate);

  for (const [from, meta, label] of [["Kitsu", entryOf(100), SEASONS[0]], ["TMDB", SHOW.tmdb, SEASONS[0]], ["IMDb", SHOW.imdb, SEASONS[0]], ["a later part", entryOf(104), SEASONS[3]]]) {
    await show(meta, label);
    await button.click();
    await rows.first().waitFor();
    const names = await listed();
    assert.deepEqual(names.slice(0, 6), SEASONS, `${from}: the seasons in order`);
    const text = await page.locator("[data-season-menu]").innerText();
    for (const kind of EXTRAS) assert.ok(text.includes(kind), `${from}: "${kind}" is missing in ${text}`);
    assert.ok(text.indexOf("أفلام") > text.indexOf("الجزء 2"), `${from}: films come after the seasons`);
    assert.ok(text.includes("Sky Harbor: School Days") && text.includes("مسلسلات مرتبطة"), `${from}: the related series`);
    assert.ok(!text.includes("Recap"), `${from}: a recap is not listed`);
    assert.ok(text.indexOf("Noodles") > text.indexOf("أفلام"), `${from}: a commercial is no season`);
    assert.equal(new Set(names).size, names.length, `${from}: nothing twice in ${names}`);
    assert.ok(text.includes("قادمة"), `${from}: the part to come says so`);
    assert.equal(await page.locator('[data-season-menu] [aria-current="true"]').count(), 1, `${from}: one is on show`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/anime-seasons-${from.replace(/ /g, "-")}.png` });
    await page.keyboard.press("Escape");
    await rows.first().waitFor({ state: "detached" });
    assert.ok(await box.isVisible(), `${from}: Escape closes the menu, not the page`);
    console.log(`opened from ${from}: ok`);
  }

  await show(entryOf(100), SEASONS[0]);
  assert.deepEqual(await titles(), Array.from({ length: 12 }, (_, i) => (i === 7 ? "الحلقة 8" : `Chapter 100-${i + 1}`)), "each episode once, in order, with a name in Arabic where it has none");
  console.log("episodes: ok");

  // The characters in AniList's order, in Arabic. They are nobody at TMDB: a card
  // that opened a page would open a stranger's.
  const people = page.locator("[data-person-card]:visible");
  await people.first().scrollIntoViewIfNeeded();
  // What is far from the window is not drawn, and says nothing until then.
  await people.first().getByText(/^هانا/).waitFor({ timeout: 5000 });
  const cards = await people.evaluateAll((all) => all.map((el) => ({ tag: el.tagName, text: [...el.querySelectorAll("p")].map((p) => p.textContent.trim()) })));
  assert.equal(cards.length, CHARACTERS.length);
  assert.deepEqual(cards.map((c) => c.tag), CHARACTERS.map(() => "DIV"), "a character's card opens nothing");
  assert.deepEqual([cards[1].text[1], cards[2].text[1]], ["شخصية رئيسية", "شخصية مساندة"]);
  assert.ok(cards.every((c) => c.text.every((line) => /[؀-ۿ]/.test(line) && !/[a-z]/i.test(line))), JSON.stringify(cards));
  assert.match(cards[0].text[0], /^هانا/, "the best known first");
  console.log(`characters: ok: ${cards.map((c) => c.text.join(" / ")).join(", ")}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/anime-characters.png` });

  // By keyboard: the menu takes the focus, keeps Tab and the arrows, and gives the
  // focus back.
  const focused = (el) => el === document.activeElement;
  await button.focus();
  await page.waitForTimeout(200); // the page has moved to it: a menu closes when it moves
  await page.keyboard.press("Enter");
  await rows.first().waitFor();
  assert.ok(await rows.first().evaluate(focused), "the season on show has the focus");
  const all = await rows.count();
  for (let i = 0; i < all; i++) {
    await page.keyboard.press("Tab");
    assert.ok(await rows.nth((i + 1) % all).evaluate(focused), `Tab goes round the menu: stop ${i + 1}`);
  }
  await page.keyboard.press("Escape");
  await rows.first().waitFor({ state: "detached" });
  await page.waitForTimeout(100);
  assert.ok(await button.evaluate(focused), "the button has the focus again");
  await page.keyboard.press("Enter");
  await rows.first().waitFor();
  await page.keyboard.press("ArrowDown");
  assert.ok(await rows.nth(1).evaluate(focused), "the arrow goes to the next season");
  await page.keyboard.press("Enter");
  await button.filter({ hasText: SEASONS[1] }).waitFor({ timeout: 10_000 });
  await box.getByText("Chapter 102-1", { exact: true }).waitFor();
  assert.ok(!(await titles()).some((x) => x.includes("100-")), "only the episodes of the season on show");
  console.log("keyboard: ok");

  assert.deepEqual(app.errors.filter((e) => !e.includes("Failed to load resource")), []);
} finally {
  await app.browser.close();
}
process.exit(0);
