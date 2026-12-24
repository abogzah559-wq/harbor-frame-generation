// Long names where they are shown large: at most two lines of one width and a
// small one under them, whole, at every window size.
//
//   node tests/ui/long-names.mjs [folder for pictures]
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const pictures = process.argv[2];
let failed = 0;
const check = (ok, name) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };

const NAMES = [
  "ديون",
  "المحقق كونان",
  "ميزاميتارا سايكيو سوبي تو أوتشوسين موتشي",
  "سبايدر مان: لا طريق للعودة",
  "أتاك أون تايتن · الموسم الأخير · الجزء 2",
  "كيمي نو كوتو غا داي داي داي داي داي سوكي نا هياكونين نو كانوجو",
  "سيد الخواتم: عودة الملك",
  "الرجل الذي أحب السينما أكثر من أي شيء آخر في هذا العالم الواسع الكبير",
  "The Hitchhiker's Guide to the Galaxy",
  "Birds of Prey: And the Fantabulous Emancipation of One Harley Quinn",
  "قسطنطينوبوليسيستانبوليةوالمدينةالقديمةجدا",
];
const film = (n, name) => ({ id: `tt000800${n}`, type: "movie", name, releaseInfo: "2024", poster: `https://pics.test/poster/${n}.png`, background: `https://pics.test/b/${n}.png`, description: "قصة قصيرة عن شخص يبحث عن شيء ضاع منه منذ زمن بعيد." });

const net = fakeNetwork();
for (const [width, height] of [[1920, 1080], [1280, 720], [2560, 1440]]) {
  const app = await open({ width, height, route: net.route, settings: { tmdbKey: "k" } });
  const { page } = app;
  await page.waitForFunction(() => window.harbor?.navigate);
  for (const [i, name] of NAMES.entries()) {
    await app.show({ kind: "meta", meta: film(i, name) });
    await page.waitForFunction((n) => [...document.querySelectorAll("h1")].some((h) => h.checkVisibility() && h.textContent === n), name, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(500);
    const seen = await page.evaluate(() => {
      const h1 = [...document.querySelectorAll("h1")].filter((h) => h.checkVisibility()).at(-1);
      const range = document.createRange();
      const line = (el) => { range.selectNodeContents(el); const r = range.getBoundingClientRect(); return { width: r.width, left: r.left, right: r.right, size: parseFloat(getComputedStyle(el).fontSize) }; };
      const all = [...h1.children].map(line);
      const sub = h1.querySelector(".title-plate-sub") ? all.pop() : null;
      const box = h1.getBoundingClientRect();
      return { text: h1.textContent, lines: all, sub, height: box.height, left: box.left, right: box.right, full: parseFloat(getComputedStyle(h1).fontSize) };
    });
    const tag = `${width}: ${name.slice(0, 34)}`;
    const rows = [...seen.lines, ...(seen.sub ? [seen.sub] : [])];
    check(seen.text === name, `${tag}: whole (${seen.lines.length}${seen.sub ? " + 1" : ""} lines, ${seen.lines.map((l) => Math.round(l.size)).join("/")}${seen.sub ? `, ${Math.round(seen.sub.size)}` : ""} px, ${Math.round(seen.height)} px high)`);
    check(seen.lines.length <= 2 && rows.every((r) => r.left >= seen.left - 3 && r.right <= seen.right + 3), `${tag}: at most two lines, inside its room`);
    if (seen.lines.length === 2) check(Math.abs(seen.lines[0].width - seen.lines[1].width) < 0.06 * seen.lines[0].width, `${tag}: both as wide (${seen.lines.map((l) => Math.round(l.width))})`);
    if (seen.sub) check(seen.sub.size < seen.lines[0].size * 0.75 && seen.sub.size >= 15, `${tag}: the rest is smaller, and can be read`);
    check(seen.height <= seen.full * 3, `${tag}: not higher than three lines`);
    if (pictures) await page.screenshot({ path: `${pictures}/name-${width}-${i}.png` });
  }
  check(app.errors.filter((e) => e.startsWith("pageerror")).length === 0, `${width}: no errors`);
  await app.close();
}
process.exit(failed ? 1 : 0);
