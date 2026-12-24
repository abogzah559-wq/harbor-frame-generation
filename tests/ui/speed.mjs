// Times a second start and everyday use on an ordinary connection: every answer
// takes 150 ms plus its size at 20 Mbit/s. Fails when a budget is not met.
//
//   pnpm build && node tests/ui/speed.mjs            check the budgets
//   HARBOR_UI_URL=<another build> node … --only-show  numbers of that build, no verdict
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const net = fakeNetwork();
const route = async (req) => {
  const r = await net.route(req);
  if (r) await new Promise((ok) => setTimeout(ok, 150 + (r.body?.length ?? 0) / 2500));
  return r;
};
const app = await open({ width: 1920, height: 1080, route, settings: { tmdbKey: "test" }, storage: net.signedIn });
const { page } = app;
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable");
/** Seconds the page was busy so far. */
const busy = async () => (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
const rows = [];
const note = (name, value, unit, budget) => {
  const ok = budget == null || (value != null && value <= budget);
  rows.push(ok);
  console.log(`${ok ? "ok  " : "OVER"} ${name}: ${value == null ? "never" : Math.round(value)} ${unit}${budget == null ? "" : ` (budget ${budget})`}`);
};

await page.context().addInitScript(() => {
  const rec = (window.__t = { boot: null, home: null, rows: null, long: [] });
  new PerformanceObserver((l) => l.getEntries().forEach((e) => rec.long.push({ at: e.startTime, ms: e.duration }))).observe({ type: "longtask", buffered: true });
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const drawn = (i) => i.complete && i.naturalWidth > 0 && seen(i);
  const tick = () => {
    const now = performance.now();
    const root = document.getElementById("root");
    const boot = document.getElementById("harbor-boot");
    if (rec.boot == null && root?.childElementCount && (!boot || boot.classList.contains("gone"))) rec.boot = now;
    if (rec.home == null && [...document.querySelectorAll('[data-scroll-anchor="hero"] img')].some((i) => drawn(i) && i.getBoundingClientRect().width > innerWidth * 0.6)) rec.home = now;
    const cards = [...document.querySelectorAll("[data-scroll-anchor] .harbor-poster")].filter(seen);
    if (cards.length > 3 && cards.every((c) => [...c.querySelectorAll("img")].some(drawn))) rec.rows ??= now;
    else rec.rows = null;
    if (!rec.over) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

// The first start fills the disk; let it finish.
await page.waitForTimeout(12_000);
await page.reload({ waitUntil: "commit" });
await page.waitForTimeout(7000);
const start = await page.evaluate(() => window.__t);
note("splash screen gone", start.boot, "ms", 1200);
note("banner picture on screen", start.home, "ms", 2000);
note("every visible card has its picture", start.rows, "ms", 3500);
note("page busy during the first 7 s", start.long.filter((l) => l.at < 7000).reduce((a, l) => a + l.ms, 0), "ms in long tasks");

// Without the frames this test asks for itself, nothing draws the page again: a
// forgotten animation, also one in a row below the screen, costs over 1000 ms.
await page.evaluate(() => (window.__t.over = true));
let from = await busy();
await page.waitForTimeout(8000);
note("home at rest, 8 s", ((await busy()) - from) * 1000, "ms busy", 500);

// Scroll the whole home screen with the wheel.
await page.mouse.move(960, 600);
await page.evaluate(() => (window.__t.long.length = 0));
from = await busy();
for (let i = 0; i < 40; i++) {
  await page.mouse.wheel(0, 240);
  await page.waitForTimeout(60);
}
await page.waitForTimeout(600);
const long = await page.evaluate(() => window.__t.long.map((l) => l.ms));
note("scrolling: longest task", Math.max(0, ...long), "ms");
note("scrolling: tasks over 50 ms", long.length, "times");
note("scrolling: page busy", ((await busy()) - from) * 1000, "ms");

// A click on a poster opens the title's page: its first content, then its name
// (which waits to know whether the title has a logo instead).
for (let i = 0; i < 3; i++) {
  await page.evaluate(() => window.harbor.navigate("home"));
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector("[data-scroll-anchor] .harbor-poster")?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(600);
  const t = await page.evaluate(async (nth) => {
    const cards = [...document.querySelectorAll('[data-scroll-anchor^="row:"] .harbor-poster, [data-scroll-anchor="top10"] .harbor-poster')].filter((c) => c.checkVisibility());
    const card = cards[nth * 3];
    const old = new Set(document.querySelectorAll("h1, img, button"));
    const t0 = performance.now();
    let first = null;
    (card.closest("button, a, [role=button]") ?? card.querySelector("button, a, [role=button]") ?? card).click();
    while (performance.now() - t0 < 5000) {
      await new Promise(requestAnimationFrame);
      const fresh = [...document.querySelectorAll("h1, img, button")].filter((e) => !old.has(e) && e.checkVisibility() && e.getBoundingClientRect().bottom > 90 && e.getBoundingClientRect().top < innerHeight);
      if (fresh.length) first ??= performance.now() - t0;
      if (fresh.some((e) => e.tagName === "H1" && e.textContent.trim())) return { first, name: performance.now() - t0 };
    }
    return { first, name: null };
  }, i);
  note(`title page ${i + 1}: first content`, t.first, "ms", i === 0 ? null : 300);
  note(`title page ${i + 1}: its name`, t.name, "ms", 800);
}
for (const view of ["library", "calendar", "settings", "addons"]) {
  const t = await page.evaluate(async (v) => {
    const texts = () => new Set([...document.querySelectorAll("main, [data-view]")].filter((m) => m.checkVisibility() && m.innerText.trim().length > 20));
    const before = texts();
    const t0 = performance.now();
    window.harbor.navigate(v);
    while (performance.now() - t0 < 6000) {
      await new Promise(requestAnimationFrame);
      if ([...texts()].some((m) => !before.has(m))) return performance.now() - t0;
    }
    return null;
  }, view);
  note(`${view} opens`, t, "ms", 800);
  await page.waitForTimeout(500);
}
await app.close();
process.exit(rows.every(Boolean) || process.argv.includes("--only-show") ? 0 : 1);
