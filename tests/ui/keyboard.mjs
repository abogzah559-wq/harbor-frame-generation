// The keyboard alone: what opens over the page keeps Tab to itself, gives the
// focus back when it closes, and nothing that cannot be seen takes a stop.
//
//   pnpm build && node tests/ui/keyboard.mjs
import { strict as assert } from "node:assert";
import { fakeNetwork } from "./fake-network.mjs";
import { chromium, serve } from "./harness.mjs";
import { ARABIC } from "./english.mjs";
import { SCREENS, openApp } from "./tour.mjs";

const server = await serve();
const browser = await chromium.launch();
const app = await openApp({ server, browser, size: [1280, 800], net: fakeNetwork() });
const { page } = app;
await page.waitForFunction(() => document.querySelector('[data-scroll-anchor^="row:"] h3 button'), null, { timeout: 20_000 });
await page.waitForTimeout(1500);

const at = () =>
  page.evaluate(() => {
    const el = document.activeElement;
    const seen = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    return { name: el.getAttribute("aria-label") || el.textContent.trim().slice(0, 40), menu: !!el.closest("[data-harbor-sidebar]"), modal: !!el.closest('[aria-modal="true"]'), seen, body: el === document.body };
  });
const press = async (key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(60);
  return at();
};

// Every stop of the page can be seen.
const hidden = [];
for (let i = 0; i < 40; i++) {
  const now = await press("Tab");
  if (now.menu || (!now.body && !now.seen && (await page.waitForTimeout(350), !(await at()).seen))) hidden.push(now.name);
}
assert.deepEqual(hidden, [], "no stop on something hidden");
console.log("ok stops");

// The side menu.
await page.locator(".harbor-menu-fab").focus();
await page.keyboard.press("Enter");
await page.waitForTimeout(400);
const inside = new Set();
for (let i = 0; i < 30; i++) {
  const now = await press("Tab");
  assert.ok(now.menu, `Tab stays in the open menu: ${now.name}`);
  inside.add(now.name);
}
assert.ok(inside.size > 8 && inside.size < 30, `it goes round the menu: ${inside.size} stops`);
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
assert.equal(await page.evaluate(() => document.activeElement.classList.contains("harbor-menu-fab")), true, "the menu button has the focus again");
console.log("ok menu");

// The page itself, before anything in it has the focus.
await app.show(SCREENS.movies);
await page.waitForTimeout(1500);
const scroll = () => page.evaluate(() => { const m = document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest("main"); return { top: m.scrollTop, left: m.scrollHeight - m.clientHeight - m.scrollTop }; });
await page.evaluate(() => document.activeElement.blur());
await page.keyboard.press("PageDown");
await page.waitForTimeout(700);
assert.ok((await scroll()).top > 400, `PageDown moves the page: ${(await scroll()).top}`);
await page.keyboard.press("End");
await page.waitForTimeout(2000);
assert.ok((await scroll()).left <= 2, `one End reaches the end: ${(await scroll()).left} px are left`);
await page.keyboard.press("Home");
await page.waitForTimeout(700);
assert.equal((await scroll()).top, 0, "Home goes back up");
// What gets the focus from below stands clear of the top bar.
await page.evaluate(() => { const m = document.elementFromPoint(innerWidth / 2, innerHeight / 2).closest("main"); m.scrollTop = 1400; });
await page.waitForTimeout(800);
const top = await page.evaluate(() => {
  const above = [...document.querySelectorAll("main button:has([data-preview-anchor])")].filter((e) => e.checkVisibility() && e.getBoundingClientRect().bottom < -50 && e.getBoundingClientRect().left > 100).at(-1);
  above.focus();
  return new Promise((done) => setTimeout(() => done(above.getBoundingClientRect().top), 600));
});
assert.ok(top >= 80, `the focused poster is below the top bar: ${top}`);
console.log("ok page keys");

// The search, which takes the focus itself.
await app.show(SCREENS.movies);
await page.waitForTimeout(1500);
const card = page.locator("main button:has([data-preview-anchor])").filter({ visible: true }).nth(1);
await card.focus();
const from = await at();
await page.keyboard.press("/");
await page.waitForSelector('[aria-modal="true"]', { timeout: 8000 });
await page.waitForTimeout(300);
for (let i = 0; i < 12; i++) {
  const now = await press(i % 3 === 2 ? "Shift+Tab" : "Tab");
  assert.ok(now.modal, `Tab stays in the search: ${now.name}`);
}
await page.keyboard.press("Escape");
await page.waitForTimeout(500);
assert.equal(await page.locator('[aria-modal="true"]').count(), 0, "Escape closes it");
assert.equal((await at()).name, from.name, "the card has the focus again");
console.log("ok search");

// A window whose field takes the focus the moment it opens.
await app.show(SCREENS.library);
await page.getByRole("button", { name: ARABIC["My Lists"], exact: true }).first().click();
const add = page.getByRole("button", { name: ARABIC["New list"], exact: true }).first();
await add.focus();
const opener = await at();
await page.keyboard.press("Enter");
await page.waitForSelector('[aria-modal="true"] input', { timeout: 5000 });
assert.ok((await at()).modal, "the field of the window has the focus");
await page.keyboard.press("Escape");
await page.waitForTimeout(400);
assert.equal(await page.locator('[aria-modal="true"]').count(), 0, "Escape closes the window");
assert.equal((await at()).name, opener.name, "what opened it has the focus again");
console.log("ok window");

// The search among the episodes belongs to its page: Escape on a page above is not for it.
await app.show(SCREENS["detail-series"]);
await page.getByRole("button", { name: ARABIC["Search episodes"], exact: true }).filter({ visible: true }).first().click();
const field = page.getByPlaceholder(ARABIC["Search episodes across all seasons"]);
await field.fill("1");
await page.locator("button", { hasText: "ممثل 1" }).filter({ visible: true }).first().click();
await field.waitFor({ state: "hidden", timeout: 5000 });
await page.waitForTimeout(800);
await page.keyboard.press("Escape");
await field.waitFor({ timeout: 5000 });
assert.equal(await field.inputValue(), "1", "one Escape leaves the page above, and the search below is as it was");
await field.focus();
await page.keyboard.press("Escape");
assert.equal(await field.inputValue(), "", "there, Escape empties the search first");
console.log("ok page");

await browser.close();
process.exit(0);
