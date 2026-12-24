// Without a network a page says so, with a button, in the place of its lists:
// no grey boxes for ever and no "nothing here" that is not true. When the
// network is back the lists come by themselves, and the button works too.
//
//   pnpm build && node tests/ui/no-network.mjs [--shots=<dir>] [--screen=home]
import { strict as assert } from "node:assert";
import { fakeNetwork } from "./fake-network.mjs";
import { chromium, serve } from "./harness.mjs";
import { SCREENS, openApp } from "./tour.mjs";

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const PAGES = ["home", "movies", "shows", "kids", "discover", "service", "person", "collection", "filter", "award"];
const only = arg("screen")?.split(",");
const server = await serve();
const browser = await chromium.launch();

const seen = (page, what) =>
  page.evaluate((kind) => {
    const shown = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().height > 1);
    if (kind === "notice") return shown(".empty-state h2").filter((e) => e.textContent === "تعذّر الاتصال").length;
    if (kind === "grey") return shown(".harbor-loading").length;
    return shown("[data-preview-anchor], main .focus-frame").length;
  }, what);
const until = async (page, what, want, ms, says) => {
  const end = Date.now() + ms;
  let n;
  do {
    n = await seen(page, what);
    if (want(n)) return n;
    await page.waitForTimeout(200);
  } while (Date.now() < end);
  assert.fail(`${says}: ${what} ${n}`);
};

for (const name of PAGES.filter((p) => !only || only.includes(p))) {
  for (const way of ["online", "button"]) {
    const net = fakeNetwork();
    net.fail = () => true;
    const app = await openApp({ server, browser, size: [1280, 800], net });
    const { page } = app;
    if (name !== "home") await app.show(SCREENS[name]);
    await until(page, "notice", (n) => n === 1, 25_000, `${name} says that there is no connection`);
    await page.waitForTimeout(400);
    assert.equal(await seen(page, "grey"), 0, `${name}: no box waits for anything`);
    if (arg("shots") && way === "online") await page.screenshot({ path: `${arg("shots")}/${name}.png` });
    net.fail = () => false;
    if (way === "online") await page.evaluate(() => window.dispatchEvent(new Event("online")));
    else await page.locator(".empty-state button:visible").last().click();
    await until(page, "titles", (n) => n > 0, 20_000, `${name}: the titles come (${way})`);
    await until(page, "notice", (n) => n === 0, 5_000, `${name}: the notice is gone (${way})`);
    if (name === "home") {
      await page.waitForFunction(() => document.querySelectorAll(".harbor-hero-full h1, .harbor-hero-full img, .harbor-hero-full [data-title-plate]").length > 0, null, { timeout: 15_000 });
    }
    await app.close();
  }
  console.log(`ok ${name}`);
}
// The search: what could not be asked is not called "nothing found".
if (!only || only.includes("search")) {
  const net = fakeNetwork();
  net.fail = () => true;
  const app = await openApp({ server, browser, size: [1280, 800], net });
  const { page } = app;
  await page.evaluate(() => window.harbor.search());
  await page.locator('[aria-modal="true"] input').first().fill("ممثل");
  const notice = page.locator('[aria-modal="true"] .empty-state', { hasText: "تعذّر الاتصال" });
  await notice.waitFor({ timeout: 25_000 });
  if (arg("shots")) await page.screenshot({ path: `${arg("shots")}/search.png` });
  net.fail = () => false;
  await notice.locator("button").click();
  await notice.waitFor({ state: "detached", timeout: 10_000 });
  await page.waitForFunction(() => document.querySelectorAll('[aria-modal="true"] img').length > 2, null, { timeout: 15_000 });
  await app.close();

  // Nor when the questions hang: some networks swallow them without a word.
  const mute = fakeNetwork();
  const waits = await openApp({ server, browser, size: [1280, 800], net: mute });
  mute.delay = () => 60_000;
  await waits.page.evaluate(() => window.harbor.search());
  await waits.page.locator('[aria-modal="true"] input').first().fill("ممثل");
  await waits.page.locator('[aria-modal="true"] .empty-state').first().waitFor({ timeout: 25_000 });
  assert.match(await waits.page.locator('[aria-modal="true"] .empty-state').first().innerText(), /تعذّر الاتصال/, "a search nobody answers");
  await waits.close();
  console.log("ok search");
}
await browser.close();
process.exit(0);
