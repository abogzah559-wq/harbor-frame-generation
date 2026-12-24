// The texts of the player: long names are there to the last letter, and what is
// Arabic runs from right to left, though the player itself does not.
//
//   node tests/ui/player-texts.mjs
import assert from "node:assert/strict";
import { episode, movie, player } from "./player.mjs";

const AR = "المدينة التي لا ينام فيها أحد: حكاية الليلة الأخيرة قبل عودة الضوء إلى الحي القديم";
const EN = "The Extraordinary Adventures of the Last Lighthouse Keeper and the Whale Who Refused to Leave";
const show = { ...episode, title: AR, subtitle: `${EN} · S1:E3`, episode: { season: 1, episode: 3, name: AR }, meta: { ...episode.meta, name: EN } };
const HASH = "a".repeat(40);
const torrent = { ...movie, url: `http://127.0.0.1:5001/stream/${HASH}/0`, streamRef: { infoHash: HASH, fileIdx: 0, size: 4e9 } };

/** Runs in the page: the shown Arabic texts of an area that are laid out from left to right. */
const leftToRight = (root) => {
  const out = [];
  const walker = document.createTreeWalker(document.querySelector(root), NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    let box = n.parentElement;
    if (!/[\u0600-\u06ff]/.test(n.data) || !box.checkVisibility({ opacityProperty: true })) continue;
    while (getComputedStyle(box).display.startsWith("inline") && box.parentElement) box = box.parentElement;
    const css = getComputedStyle(box);
    // An upright word has no left and right.
    if (css.direction === "ltr" && css.writingMode === "horizontal-tb") out.push(n.data.trim().slice(0, 40));
  }
  return [...new Set(out)];
};

/** Runs in the page: how a text is shown, or null. */
const shown = ([text, from]) => {
  const all = [...document.querySelectorAll("[data-harbor-player] *")].filter((e) => e.textContent.trim() === text && e.checkVisibility({ opacityProperty: true }) && e.getBoundingClientRect().left >= from);
  const el = all.at(-1);
  if (!el) return null;
  const range = document.createRange();
  range.selectNodeContents(el);
  const [text_, r] = [range.getBoundingClientRect(), el.getBoundingClientRect()];
  let whole = !el.closest("[data-cut]");
  for (let p = el; p; p = p.parentElement) {
    const b = p.getBoundingClientRect();
    if (getComputedStyle(p).overflowX !== "visible" && (text_.left < b.left - 1 || text_.right > b.right + 1 || text_.bottom > b.bottom + 4)) whole = false;
  }
  return { whole, size: parseFloat(getComputedStyle(el).fontSize), left: r.left, right: r.right };
};

const { play, close } = await player();
let failed = 0;
async function test(name, settings, options, run) {
  const app = await play(settings, options);
  try {
    await app.page.setViewportSize({ width: 1280, height: 800 });
    await app.page.mouse.move(600, 400);
    await app.page.mouse.move(640, 420);
    await app.page.waitForTimeout(500);
    await run(app.page);
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}: ${e.message.split("\n").slice(0, 12).join("\n     ")}`);
  } finally {
    await app.close();
  }
}

for (const theme of ["harbor", "stremio"])
  await test(`long names in the top bar (${theme})`, { playerChromeTheme: theme }, { src: show }, async (page) => {
    for (const text of [AR, `${EN} · S1:E3`]) {
      const at = await page.evaluate(shown, [text, 0]);
      assert.ok(at, `"${text}" is not on the screen`);
      assert.ok(at.whole, `"${text}" is cut`);
      assert.ok(at.size >= 12, `"${text}" is ${at.size}px small`);
    }
  });

const open = async (page, label) => {
  await page.mouse.move(620, 410);
  await page.locator("[data-harbor-player]").getByRole("button", { name: label, exact: true }).first().click();
  await page.waitForTimeout(1200);
};
await test("the panel of episodes", {}, { src: show }, async (page) => {
  await open(page, "التالي");
  assert.deepEqual(await page.evaluate(leftToRight, "[data-harbor-player]"), []);
  assert.equal((await page.evaluate(shown, [EN, 640]))?.whole, true, "the name of the show is cut");
});
await test("the list of sources", {}, { src: show }, async (page) => {
  await open(page, "تغيير المصدر");
  assert.deepEqual(await page.evaluate(leftToRight, "[data-harbor-player]"), []);
});
// Files name their languages by a code or in English.
const SPOKEN = {
  audio: [{ id: 1, lang: "jpn", codec: "flac" }, { id: 2, lang: "mon", codec: "ac3" }, { id: 3, lang: "eng", title: "English" }],
  subs: [{ id: 1, lang: "ara", title: "Arabic", codec: "subrip" }, { id: 2, lang: "pt-BR", codec: "subrip" }, { id: 3, lang: "mon", codec: "subrip" }],
};
for (const [button, names] of [["الصوت", ["اليابانية", "المنغولية", "الإنجليزية"]], ["الترجمات", ["العربية", "البرتغالية (البرازيل)", "المنغولية"]]])
  await test(`the languages behind "${button}"`, {}, { src: movie, world: SPOKEN }, async (page) => {
    await open(page, button);
    const said = await page.locator("[data-harbor-player]").innerText();
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-${button}.png` });
    for (const name of names) assert.ok(said.includes(name), `${name} is not in the menu: ${said.replaceAll("\n", " ")}`);
    assert.doesNotMatch(said, /\b(Japanese|mon|English|Arabic|Portuguese)\b/i);
  });
await test("a device to cast to, chosen with the keyboard", {}, { src: movie, invoke: { cast_discover: () => [{ id: "a", name: "تلفزيون الصالة", kind: "chromecast", host: "10.0.0.5", port: 8009, model: null, control_url: null, audio_only: false }] } }, async (page) => {
  await page.mouse.move(620, 410);
  await page.locator("[data-harbor-player]").getByRole("button", { name: "العرض على التلفزيون", exact: true }).first().focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("dialog", { name: "العرض على التلفزيون" });
  const device = menu.getByRole("button", { name: /تلفزيون الصالة/ });
  await device.waitFor({ timeout: 5000 });
  for (let i = 0; i < 6 && !(await device.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  assert.ok(await device.evaluate((e) => e === document.activeElement), "Tab does not reach the device");
});
await test("the page about the title", {}, { src: show }, async (page) => {
  await open(page, "معلومات العنوان");
  assert.deepEqual(await page.evaluate(leftToRight, "[data-harbor-player]"), []);
});
await test("the card of the next episode", { autoPlayNext: true, nextEpisodeLeadSec: 90 }, { src: episode, world: { at: 1370 }, wait: 2500 }, async (page) => {
  const card = page.getByText("التشغيل الآن").first();
  await card.waitFor();
  assert.equal(await card.evaluate((e) => getComputedStyle(e).direction), "rtl");
});
await test(
  "the question where to go on from",
  { resumePrompt: true },
  { src: { ...movie, title: AR }, storage: { "harbor.resume": JSON.stringify({ [movie.meta.id]: { ms: 600_000, t: Date.now() } }) } },
  async (page) => {
    const line = page.getByText("أكمل من حيث توقفت");
    await line.waitFor();
    assert.equal(await line.evaluate((e) => getComputedStyle(e).direction), "rtl");
  },
);

// mpv says nothing, so the film never comes and the screen before it stays.
const waiting = { mpv_start: () => void (window.__mpv = { ready: true, set() {}, seek() {} }) };
await test("the screen while a film loads", {}, { src: torrent, invoke: { ...waiting, torrent_engine_stats: { peers: 3, unchoked: 0, downloaded: 0, downloadSpeed: 0, streamLen: 4e9 } }, wait: 3000 }, async (page) => {
  assert.deepEqual(await page.evaluate(leftToRight, "[data-harbor-player]"), []);
  const cancel = await page.getByRole("button", { name: "إلغاء" }).boundingBox();
  assert.ok(Math.abs(cancel.x + cancel.width / 2 - 640) < 2, `the button to give up is at ${cancel.x}`);
  const shut = await page.locator(".harbor-win-close").filter({ visible: true }).first().boundingBox();
  assert.ok(shut.x < 200, `the window's buttons are at ${shut.x}, on the other side than everywhere else`);
  await page.getByText("3 مشاركين · جارٍ الاتصال").waitFor({ timeout: 3000 });
});

await close();
console.log(failed ? `${failed} faults` : "no faults");
process.exit(failed ? 1 : 0);
