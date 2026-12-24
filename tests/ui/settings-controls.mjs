// Finds a setting the way a person does: its words in the search of the
// settings, a press on the result, then its own switch, slider or field. What
// is saved must be the new value, and where another page follows it, that page
// too.
//
//   pnpm build && node tests/ui/settings-controls.mjs [only settings whose name contains this] [--shots=<dir>] [--size=960x600]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { fakeNetwork } from "./fake-network.mjs";
import { tv } from "./fake-tv.mjs";
import { CURRENT, open, serve } from "./harness.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const only = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "";
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const shots = arg("shots");
if (shots) await mkdir(shots, { recursive: true });
const [width, height] = (arg("size") ?? "1280x800").split("x").map(Number);

const now = Math.floor(Date.now() / 1000);
const SIGNED_IN = {
  "harbor.trakt.session.v1.p1": JSON.stringify({ accessToken: "x", refreshToken: "x", createdAt: now, expiresIn: 7_776_000, username: "viewer" }),
  "harbor.simkl.session.v1.p1": JSON.stringify({ accessToken: "x", createdAt: now, userId: 1, userName: "viewer", accountType: "free" }),
};

const flip = (row) => row.click();
/** What is typed in the search, the row in the section, how it is used, and what is saved then. */
const CONTROLS = {
  subtitleAutoSync: ["توقيت الترجمة", "اضبط توقيت الترجمة تلقائيًا", flip, true],
  "subProvidersEnabled.opensubtitles": ["ترجمات من OpenSubtitles", "ترجمات من OpenSubtitles", flip, false],
  "subProvidersEnabled.addons": ["ترجمات من إضافاتك", "ترجمات من إضافاتك", flip, false],
  stremioServerTranscode: ["دع الخادم يحوّل", "دع الخادم يحوّل ما لا يعمل على هذا الجهاز", flip, true],
  feedLocaleBias: ["قدّم لغاتي", "قدّم لغاتي في «اكتشف»", flip, false],
  tvdbPin: ["رمز المشترك", "TheTVDB · رمز المشترك", async (row, page) => {
    await row.locator("input").fill("AB12");
    await page.keyboard.press("Enter");
  }, "AB12"],
  pauseListStatusOnPause: ["احفظ أين توقفت", "احفظ أين توقفت", flip, true],
  iptvLiveContainer: ["صيغة القنوات", "صيغة القنوات", (row) => row.getByRole("button", { name: "HLS" }).click(), "m3u8"],
  iptvEpgOffsetHours: ["حرّك مواعيد الدليل", "حرّك مواعيد الدليل", async (row, page) => {
    await row.locator("input[type=range]").focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowUp");
  }, 2],
};

const server = await serve();
const browser = await chromium.launch();
let failed = 0;
const test = async (name, run) => {
  if (!name.includes(only)) return;
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message.split("\n").slice(0, 6).join("\n      ")}`);
  }
};
const start = async (extra = {}) => {
  const net = fakeNetwork();
  net.extra = extra.answer ? (url, req) => extra.answer(url, req, net) : tv.extra;
  const app = await open({
    server, browser, width, height, reducedMotion: true, route: net.route, storage: { ...net.signedIn, ...SIGNED_IN },
    settings: { ...CURRENT, ...tv.settings, tmdbKey: "test", tvdbKey: "test", ...extra.settings },
  });
  await app.page.waitForFunction(() => window.harbor?.navigate);
  return app;
};

const search = (page) => page.locator("nav.bg-surface input");
/** The row of a setting: a switch, or the box around the name and its control. */
const rowOf = (page, name) =>
  page.locator("main button[role=switch], main div.rounded-xl, main div.flex.flex-col.gap-3").filter({ has: page.getByText(name, { exact: true }) }).last();
async function use(app, key) {
  const { page } = app;
  const [words, name, act] = CONTROLS[key];
  await search(page).fill(words);
  await page.locator("nav.bg-surface button", { has: page.getByText(name, { exact: true }) }).first().click();
  const row = rowOf(page, name);
  await row.waitFor();
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await act(row, page);
  await page.waitForTimeout(500);
  if (shots) await page.screenshot({ path: `${shots}/${key}-${width}x${height}.png` });
}
const saved = (page, key) => page.evaluate((k) => k.split(".").reduce((v, part) => v?.[part], JSON.parse(localStorage.getItem("harbor.settings"))), key);

const app = await start();
await app.goto("settings");
await search(app.page).waitFor();
for (const key of Object.keys(CONTROLS)) {
  await test(key, async () => {
    const before = await saved(app.page, key);
    await use(app, key);
    const after = await saved(app.page, key);
    assert.notDeepEqual(before, CONTROLS[key][3], "it already has the value");
    assert.deepEqual(after, CONTROLS[key][3]);
  });
}
await test("the setting that was looked for is marked for a moment", async () => {
  const { page } = app;
  const [words, name] = Object.values(CONTROLS)[0];
  await search(page).fill(words);
  await page.locator("nav.bg-surface button", { has: page.getByText(name, { exact: true }) }).first().click();
  const marked = page.locator(".harbor-found");
  await marked.waitFor();
  // The page moves less for this test, so the mark is asked for its colours itself.
  const colours = await marked.evaluate((el) => {
    el.style.setProperty("animation-duration", "2s", "important");
    const [a] = el.getAnimations();
    a.pause();
    return [0, 1000, 1999].map((at) => ((a.currentTime = at), getComputedStyle(el).outlineColor));
  });
  const [before, during, after] = colours;
  assert.match(before, /, 0\)|\/ 0\)|transparent/, colours.join());
  assert.notEqual(during, before, colours.join());
  assert.notEqual(during, after, colours.join());
});
await test("the reset gives all of them back", async () => {
  const { page } = app;
  await page.getByRole("button", { name: "إعادة ضبط", exact: true }).last().click();
  await page.getByRole("button", { name: "تجاهل التغييرات" }).click();
  await page.waitForTimeout(500);
  for (const key of Object.keys(CONTROLS)) assert.notDeepEqual(await saved(page, key), CONTROLS[key][3], key);
});
await app.close();

await test("the guide follows its shift at once", async () => {
  const live = await start();
  const { page } = live;
  /** Title, line and place of every programme that is drawn. */
  const programmes = () =>
    page.evaluate(() => [...document.querySelectorAll("button[data-program]")].map((b) => `${b.getAttribute("aria-label").split(",")[0]} ${b.parentElement.style.top} ${parseFloat(b.parentElement.style.insetInlineStart)}`));
  await page.evaluate(() => localStorage.setItem("harbor.iptv.viewMode", "guide"));
  await live.goto("live");
  await page.waitForSelector("button[data-program]");
  const before = await programmes();
  await live.goto("settings");
  await search(page).waitFor();
  await use(live, "iptvEpgOffsetHours");
  await live.goto("live");
  await page.getByRole("button", { name: "تطبيق", exact: true }).click();
  await page.waitForSelector("button[data-program]");
  await page.waitForTimeout(500);
  const after = new Set(await programmes());
  if (shots) await page.screenshot({ path: `${shots}/guide-${width}x${height}.png` });
  await live.close();
  // two hours, at five pixels a minute; what moved out of the window is not drawn
  const moved = before.map((p) => p.replace(/[\d.-]+$/, (at) => Number(at) + 600)).filter((p) => Number(p.split(" ").at(-1)) < 1800);
  assert.ok(moved.length > 10);
  assert.deepEqual(moved.filter((p) => !after.has(p)), []);
});

await test("the rows of Discover follow the languages at once", async () => {
  // Every second title is Korean, which is not one of the languages of the viewer.
  const korean = (id) => id % 2 === 1;
  const app = await start({
    answer: (url, req, net) => {
      if (!/api\.themoviedb\.org.*\/(discover|trending)\//.test(url)) return null;
      const answer = net.answer(new URL(url), req);
      const body = JSON.parse(answer.body);
      body.results = body.results.map((r) => ({ ...r, original_language: korean(r.id) ? "ko" : "en" }));
      return { ...answer, body: JSON.stringify(body) };
    },
  });
  const { page } = app;
  /** The numbers in the names of the first row: "فيلم رقم 7". */
  const row = async () => {
    await page.waitForTimeout(2500);
    return page.evaluate(() => {
      const rows = [...document.querySelectorAll(".harbor-row-track")].filter((e) => e.checkVisibility() && !e.closest("[data-scroll-anchor=hero]"));
      const names = rows.map((r) => [...r.querySelectorAll("button")].map((b) => b.innerText.match(/رقم (\d+)/)?.[1]).filter(Boolean).map(Number));
      return names.find((n) => n.length > 5) ?? [];
    });
  };
  await app.goto("discover");
  const before = await row();
  await app.goto("settings");
  await search(page).waitFor();
  await use(app, "feedLocaleBias");
  await app.goto("discover");
  await page.getByRole("button", { name: "تطبيق", exact: true }).click();
  const after = await row();
  await app.close();
  const firstKorean = (list) => list.findIndex(korean);
  assert.ok(firstKorean(before) >= 5 || firstKorean(before) === -1, `Korean ones are not last: ${before}`);
  assert.ok(firstKorean(after) >= 0 && firstKorean(after) < 2, `the row did not change: ${after}`);
});

await browser.close();
server.stop();
process.exit(failed ? 1 : 0);
