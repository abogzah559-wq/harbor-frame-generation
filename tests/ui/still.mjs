// Nothing on a page moves while it loads. Every page is opened from the home page
// on an ordinary connection, and Chromium itself tells what moved and how far.
//
//   pnpm build && node tests/ui/still.mjs [--size=1440x900] [--screen=anime,filter] [--why]
import { fakeNetwork } from "./fake-network.mjs";
import { chromium, open, serve } from "./harness.mjs";
import { SCREENS } from "./tour.mjs";

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const [width, height] = (arg("size") ?? "1440x900").split("x").map(Number);
const why = process.argv.includes("--why");
const names = arg("screen")?.split(",") ?? Object.keys(SCREENS).filter((k) => k !== "player" && !k.startsWith("tv"));
/** What a glance does not catch: a heading that grows by a word, for example. */
const LIMIT = 0.01;

const net = fakeNetwork();
// Not all at once: each address has a time of its own, the same in every run.
const wait = (url) => 120 + ([...url].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 500);
const route = async (req) => {
  const r = await net.route(req);
  if (r) await new Promise((ok) => setTimeout(ok, wait(req.url)));
  return r;
};
const server = await serve();
const browser = await chromium.launch();
let failed = 0;
for (const name of names) {
  const app = await open({ server, browser, width, height, route, settings: { tmdbKey: "test" }, storage: net.signedIn });
  const { page } = app;
  await page.waitForTimeout(1500);
  // The gleam on what is still loading moves on purpose, and Chromium counts it.
  await page.addStyleTag({ content: ".harbor-loading::after { animation: none !important; }" });
  await page.evaluate(() => {
    window.__moved = [];
    const tell = (n) => (n?.nodeType === 1 ? `${n.tagName.toLowerCase()}.${String(n.className?.baseVal ?? n.className).slice(0, 70)} «${n.textContent.trim().slice(0, 24)}»` : `text «${n?.textContent?.trim().slice(0, 24)}»`);
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        // The sharp picture of a banner takes the place of the soft one, which is a little larger.
        if (!e.sources.every((s) => s.node?.matches?.('img[class*="object-position:inherit"]')))
        window.__moved.push({ at: Math.round(e.startTime), by: e.value, what: e.sources.slice(0, 4).map((s) => `${tell(s.node)} ${Math.round(s.previousRect.x)},${Math.round(s.previousRect.y)} ${Math.round(s.previousRect.width)}×${Math.round(s.previousRect.height)} → ${Math.round(s.currentRect.x)},${Math.round(s.currentRect.y)} ${Math.round(s.currentRect.width)}×${Math.round(s.currentRect.height)}`) });
    }).observe({ type: "layout-shift", buffered: false });
  });
  if (name === "search") await page.evaluate(() => window.harbor.search());
  else await app.show(SCREENS[name]);
  await page.waitForTimeout(6000);
  const moved = await page.evaluate(() => window.__moved);
  const sum = moved.reduce((n, m) => n + m.by, 0);
  if (sum > LIMIT) failed++;
  console.log(`${sum > LIMIT ? "MOVES" : "still"} ${name}  ${sum.toFixed(3)}`);
  if (why) for (const m of moved.sort((a, b) => b.by - a.by).slice(0, 4)) console.log(`   ${m.by.toFixed(3)} at ${m.at}\n      ${m.what.join("\n      ")}`);
  await app.close();
}
await browser.close();
server.close?.();
process.exit(failed ? 1 : 0);
