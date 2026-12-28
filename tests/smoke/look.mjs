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
import { showFrame } from "../ui/show-frame.mjs";
import { pages } from "./pages.mjs";
import { scrollHome } from "./scroll.mjs";
import { shoot } from "./window.mjs";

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
  // As large as the screen, which the workflow makes 1920x1080.
  await page.evaluate(() => innerWidth < screen.availWidth - 20 && window.__TAURI_INTERNALS__.invoke("plugin:window|toggle_maximize", { label: "main" })).catch((e) => console.log(`     not maximized: ${e.message}`));
  await page.waitForTimeout(1500);
  const size = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
  console.log(`     the window: ${size.join(" x ")}`);
  check("the window is as large as a usual screen", size[0] * size[2] >= 1900, `${size[0]} x ${size[1]}`);
  for (const visit of ["first visit", "next visit"]) {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('main [data-scroll-anchor^="row:"]', { timeout: 60_000 });
    const trace = path.join(out, `${visit.replace(" ", "-")}.trace.json`);
    const r = (found[visit] = await scrollHome(page, { browser: page.context().browser(), trace }));
    fs.rmSync(trace, { force: true });
    await shoot(page, path.join(out, `home-${visit.replace(" ", "-")}.jpg`));
    console.log(`     ${visit}, ${r.hz} Hz, down: ${line(r.down)}`);
    console.log(`     ${visit}, ${r.hz} Hz, up:   ${line(r.up)}`);
    console.log(`     ${visit}, the page's own work: ${JSON.stringify(r.busy)}`);
    check(`${visit}: the front page rolls to its end and back`, r.down.px > 1500 && r.down.frames > 60 && r.down.short < 5 && r.up.left < 5, `${r.down.px} px, ${r.down.short} px before its end, back at ${r.up.left}`);
    // Every card is drawn once. Drawn again with each strip of the page that comes in, it is ten seconds.
    check(`${visit}: what is drawn stays drawn`, r.busy.drawn < 4000, `${r.busy.drawn} ms of drawing`);
  }
  for (const [what, view, card] of [["a poster", "home", ".harbor-row-track .harbor-lift"], ["a collection", "hub", ".harbor-tile"]]) {
    await page.evaluate(showFrame, { kind: view });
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
      check(`${what} is never dark while the mouse comes to it`, seen.on && seen.pictures > 0 && seen.frames > 2 && seen.darkest > 0.88, `${seen.on ? "" : "the mouse is not on it, "}${seen.pictures} pictures, ${seen.frames} frames, the darkest ${seen.darkest} of the card at rest`);
    }
  }
  await pages(page, path.join(out, "pages"), check);
  const log = path.join(process.env.LOCALAPPDATA, "app.harbor", "boost", "player-log.txt");
  const own = fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter((l) => l.includes("[scroll]")) : [];
  found.log = own;
  console.log(own.slice(0, 6).map((l) => `     ${l}`).join("\n"));
  check("the log tells how the page moved", own.some((l) => /\d+ frames at \d+ Hz/.test(l)), `${own.length} lines`);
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
