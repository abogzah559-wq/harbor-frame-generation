// Escape closes what is open on top, and only that: the page behind stays.
//
//   node tests/ui/escape.mjs
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const net = fakeNetwork();
const app = await open({ route: net.route, settings: { tmdbKey: "test" }, storage: net.signedIn });
const { page } = app;
page.setDefaultTimeout(5000);
const wait = (ms) => page.waitForTimeout(ms);
const visible = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((e) => { const r = e.getBoundingClientRect(); return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.width > 0 && r.right > 0 && r.left < innerWidth; }), sel);
/** The page in view: the big title nearest to the top. */
const pageName = () => page.evaluate(() => [...document.querySelectorAll("main")].filter((m) => m.checkVisibility({ visibilityProperty: true, opacityProperty: true })).at(-1)?.innerText.slice(0, 40));
let failed = 0;
const check = (ok, name) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };

/** Opens something on the films page, presses Escape, and looks at both. */
async function layer(name, route, openIt, sel) {
  await app.show(route);
  await wait(1800);
  await openIt();
  for (let i = 0; i < 20 && !(await visible(sel)); i++) await wait(150);
  await wait(300);
  if (!(await visible(sel))) return check(false, `${name}: did not open`);
  const inside = await page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility()).every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), sel);
  check(inside, `${name}: all of it is inside the window`);
  const before = await pageName();
  await page.keyboard.press("Escape");
  await wait(600);
  check(!(await visible(sel)), `${name}: Escape closes it`);
  check((await pageName()) === before, `${name}: the page stays`);
}

const film = { id: "tmdb:movie:1001", type: "movie", name: "فيلم رقم 1", poster: "https://image.tmdb.org/t/p/w342/p1001.png" };
const show = { id: "tmdb:tv:2001", type: "series", name: "مسلسل رقم 1", poster: "https://image.tmdb.org/t/p/w342/p2001.png" };
await layer("side menu", { kind: "movies" }, () => page.locator(".harbor-menu-fab").click(), "[data-harbor-sidebar]");
await layer("poster menu", { kind: "movies" }, () => page.locator('main a:has(img), main button:has(img), main [role="button"]:has(img)').filter({ visible: true }).nth(3).hover().then(() => wait(600)).then(() => page.mouse.down({ button: "right" })).then(() => page.mouse.up({ button: "right" })), "[role=menu]");
await layer("search", { kind: "meta", meta: film }, () => page.evaluate(() => window.harbor.search()), 'input[type="text"]:focus');
await layer("season list", { kind: "meta", meta: show }, async () => { await page.locator("button").filter({ hasText: "الموسم 1" }).filter({ visible: true }).last().hover(); await wait(600); await page.mouse.down(); await page.mouse.up(); }, ".animate-fade-in.fixed");

// The menu of the profile lies over the side menu: one Escape each.
await app.show({ kind: "movies" });
await wait(1200);
await page.locator(".harbor-menu-fab").click();
await wait(500);
const PROFILE = "[data-harbor-sidebar] button[aria-haspopup='menu'][aria-expanded='true']";
await page.locator("[data-harbor-sidebar] button[aria-haspopup='menu']").click();
await wait(400);
check(await visible(PROFILE), "profile menu: opens");
await page.keyboard.press("Escape");
await wait(500);
check(!(await visible(PROFILE)) && (await visible("[data-harbor-sidebar]")), "profile menu: Escape closes it alone");
await page.keyboard.press("Escape");
await wait(500);
check(!(await visible("[data-harbor-sidebar]")), "side menu: the next Escape closes it");

// The settings stay mounted after they are left. What was open in them does not take the key of another page.
const theme = () => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem("harbor.settings") ?? "{}").theme));
await app.goto("settings");
await page.locator("nav.bg-surface button", { hasText: "الثيم والمظهر" }).first().click();
await page.locator("#harbor-theme-editor-anchor").waitFor();
await page.evaluate(() => window.dispatchEvent(new Event("harbor:open-theme-editor")));
const EDITOR = "#harbor-theme-editor-anchor input, #harbor-theme-editor-anchor .btn";
await wait(800);
check(await visible(EDITOR), "theme editor: opens");
const chosen = await theme();
await app.show({ kind: "movies" });
await wait(1200);
await page.keyboard.press("Escape");
await wait(600);
check((await theme()) === chosen, "theme editor left open: Escape on another page does not touch the theme");
await app.close();
process.exit(failed ? 1 : 0);
