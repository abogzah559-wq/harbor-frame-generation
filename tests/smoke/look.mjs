/**
 * How the installed Windows app looks and moves.
 *
 *   node tests/smoke/look.mjs <folder with harbor.exe> <output folder>
 *
 * Rolls the front page to its end and back and tells how long the frames took,
 * once as it comes from the network and once as somebody finds it who was here
 * before; then opens the pages of 30 anime. Writes look.json, table.json, a trace
 * and pictures. The machine has no graphics card: what it draws is slower than
 * on any real computer, what the page itself does takes about as long.
 */
import fs from "node:fs";
import path from "node:path";
import { closePort, launch, openPort, program } from "./app.mjs";
import { hoverCard } from "./hover.mjs";
import { pages } from "./pages.mjs";
import { scrollHome } from "./scroll.mjs";

const [dir, out] = process.argv.slice(2).map((p) => path.resolve(p));
fs.mkdirSync(out, { recursive: true });
const found = {};
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${detail}`);
};
const line = (r) => `${r.frames} frames, median ${r.median}, p95 ${r.p95}, p99 ${r.p99}, longest ${r.max} ms, late ${r.late} (${r.latePercent}%), page busy over 50 ms ${r.longTasks}x (longest ${r.longest}), ${r.px} px`;

openPort();
const app = await launch(program(dir));
const { page } = app;
try {
  await page.evaluate(() => {
    localStorage.setItem("harbor.onboarding", JSON.stringify({ onboarded: true, nudges: {} }));
    localStorage.setItem("harbor.scroll-log", "1");
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  for (const visit of ["first visit", "next visit"]) {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('main [data-scroll-anchor^="row:"]', { timeout: 60_000 });
    const trace = path.join(out, `${visit.replace(" ", "-")}.trace.json`);
    const r = (found[visit] = await scrollHome(page, { browser: page.context().browser(), trace }));
    fs.rmSync(trace, { force: true });
    await page.screenshot({ path: path.join(out, `home-${visit.replace(" ", "-")}.jpg`), type: "jpeg", quality: 82 });
    console.log(`     ${visit}, ${r.hz} Hz, down: ${line(r.down)}`);
    console.log(`     ${visit}, ${r.hz} Hz, up:   ${line(r.up)}`);
    console.log(`     ${visit}, the page's own work: ${JSON.stringify(r.busy)}`);
    check(`${visit}: the front page rolls to its end and back`, r.down.px > 1500 && r.down.frames > 60, `${r.down.px} px`);
  }
  for (const [what, view, card] of [["a poster", "home", ".harbor-row-track .harbor-lift"], ["a collection", "hub", ".harbor-tile"]]) {
    await page.evaluate((kind) => window.harbor.navigate({ kind }), view);
    await page.waitForTimeout(6000);
    // Rows that are far from the window have no cards yet.
    const all = page.locator(`main:visible ${card}`);
    await page.mouse.move(960, 640);
    for (let i = 0; i < 40 && (await all.count()) < 4; i++) {
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(400);
    }
    for (const n of [1, 3]) {
      const seen = await hoverCard(page, all.nth(n));
      (found.hover ??= []).push({ what, n, ...seen });
      check(`${what} is never dark while the mouse comes to it`, seen.frames > 2 && seen.darkest > 0.88, `${seen.frames} frames, the darkest ${seen.darkest} of the card at rest`);
    }
  }
  await page.evaluate(() => window.harbor.navigate({ kind: "home" }));
  await pages(page, path.join(out, "pages"), check);
  const log = path.join(process.env.LOCALAPPDATA, "app.harbor", "boost", "player-log.txt");
  const own = fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter((l) => l.includes("[scroll]")) : [];
  found.log = own;
  console.log(own.slice(0, 6).map((l) => `     ${l}`).join("\n"));
  check("no script errors", app.errors.length === 0, app.errors.slice(0, 3).join(" | "));
} catch (e) {
  check("the app can be looked at", false, e.stack);
} finally {
  fs.writeFileSync(path.join(out, "look.json"), JSON.stringify(found, null, 1));
  await app.close();
  closePort();
}
console.log(failed ? `${failed} checks failed` : "all good");
process.exit(failed ? 1 : 0);
