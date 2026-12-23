// Uses the settings drop-down and a dialog the way a person does: mouse, keyboard,
// Escape, no room below.
//
//   pnpm build && node tests/ui/settings-dropdown.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { open, serve } from "./harness.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const NAV = "nav.bg-surface > div:last-child button";
const server = await serve();
const browser = await chromium.launch();
const app = await open({ server, browser, width: 1280, height: 800, reducedMotion: true });
const { page } = app;

const list = page.getByRole("listbox");
const state = () =>
  page.evaluate(() => {
    const field = document.activeElement;
    const box = document.querySelector('[role="listbox"]');
    const at = document.getElementById(field.getAttribute("aria-activedescendant") ?? "");
    const f = field.getBoundingClientRect();
    const b = box?.getBoundingClientRect();
    const a = at?.getBoundingClientRect();
    return {
      open: field.getAttribute("aria-expanded") === "true" && !!box,
      text: field.textContent.trim(),
      active: at?.textContent.trim() ?? null,
      options: box ? [...box.querySelectorAll('[role="option"]')].map((o) => o.textContent.trim()) : [],
      above: b ? b.bottom <= f.top : null,
      sameEdge: b ? Math.abs(b.right - f.right) < 2 : null,
      inside: b ? b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth : null,
      scrolls: box ? box.scrollHeight > box.clientHeight + 1 : null,
      activeSeen: a && b ? a.top >= b.top - 1 && a.bottom <= b.bottom + 1 : null,
    };
  });
const key = async (...keys) => {
  for (const k of keys) await page.keyboard.press(k);
  await page.waitForTimeout(60);
  return state();
};
const section = async (index) => {
  await page.evaluate(([sel, i]) => document.querySelectorAll(sel)[i].click(), [NAV, index]);
  await page.waitForTimeout(300);
};

let failed = 0;
const test = async (name, run) => {
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message.split("\n").slice(0, 6).join("\n      ")}`);
  }
};

try {
  await app.goto("settings");
  await page.waitForSelector(NAV);
  await section(2); // library: the image sizes
  const field = page.locator(`button[role="combobox"]`).first();
  await field.scrollIntoViewIfNeeded();
  await field.focus();
  const first = (await state()).text;

  await test("arrows walk past a closed field, Enter or Alt+Down opens it", async () => {
    let s = await key("ArrowDown");
    assert.equal(await list.count(), 0);
    assert.notEqual(s.text, first, "the arrow moved on to the next control");
    await field.focus();
    assert.ok((await key("Alt+ArrowDown")).open);
    assert.ok(!(await key("Escape")).open);
    assert.ok((await key("Enter")).open);
    s = await key("Escape");
    assert.ok(!s.open && s.text === first);
  });
  await test("in the list arrows move, Home and End jump, the ends hold", async () => {
    let s = await key("Enter", "Home");
    assert.ok(s.open && s.options.length > 3);
    assert.equal(s.active, s.options[0]);
    s = await key("ArrowDown");
    assert.equal(s.active, s.options[1]);
    s = await key("End");
    assert.equal(s.active, s.options.at(-1));
    s = await key("ArrowDown");
    assert.equal(s.active, s.options.at(-1));
    s = await key("Home", "ArrowUp");
    assert.equal(s.active, s.options[0]);
    await key("Escape");
  });
  await test("Escape closes the list only: no change, still in settings", async () => {
    const s = await key("Enter", "End", "Escape");
    assert.ok(!s.open);
    assert.equal(s.text, first);
    assert.ok(await page.locator(NAV).first().isVisible(), "settings are still on screen");
  });
  await test("Enter picks, the field keeps the focus and shows the choice", async () => {
    let s = await key("Enter", "End");
    const last = s.options.at(-1);
    s = await key("Enter");
    assert.ok(!s.open);
    assert.equal(s.text, last);
    assert.equal((await key("Enter")).active, last);
    s = await key("Home", "Enter");
    assert.equal(s.text, s.text && (await key("Enter")).options[0]);
    await key("Escape");
  });
  await test("typing jumps to a matching option, Arabic letters too", async () => {
    // Playwright has no key events for an Arabic keyboard layout
    const type = async (text) => {
      for (const letter of text) await page.evaluate((k) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })), letter);
      await page.waitForTimeout(60);
      return state();
    };
    let s = await key("Enter", "Home");
    const arabic = s.options.find((o) => /^[\u0621-\u064a]/.test(o));
    const number = s.options.findLast((o) => /^\d/.test(o));
    assert.equal((await type(arabic.slice(0, 3))).active, arabic);
    await page.waitForTimeout(800); // a pause starts a new word
    assert.equal((await type(number.slice(0, 2))).active, number);
    await key("Escape");
  });
  await test("mouse: opens, lines up with the field's start, picks, closes on an outside click", async () => {
    await field.click();
    let s = await state();
    assert.ok(s.open && s.inside && s.sameEdge, JSON.stringify(s));
    const third = s.options[2];
    await list.getByRole("option").nth(2).click();
    s = await state();
    assert.ok(!s.open);
    assert.equal(s.text, third);
    await field.click();
    await page.mouse.click(5, 400);
    assert.equal(await list.count(), 0, "a click elsewhere closes it");
    assert.ok(await page.locator(NAV).first().isVisible());
  });
  await test("opens upward when there is no room below", async () => {
    await field.evaluate((el) => {
      const main = el.closest("main") ?? document.scrollingElement;
      main.scrollTop += el.getBoundingClientRect().bottom - innerHeight + 90;
    });
    await page.waitForTimeout(100);
    await field.evaluate((el) => el.focus({ preventScroll: true }));
    const s = await key("Enter");
    assert.ok(s.open && s.above && s.inside, JSON.stringify(s));
    await key("Escape");
  });
  await test("a list taller than the window scrolls and follows the keyboard", async () => {
    await page.setViewportSize({ width: 960, height: 300 });
    await page.waitForTimeout(150);
    await field.scrollIntoViewIfNeeded();
    await field.focus();
    let s = await key("Enter", "End");
    assert.ok(s.open && s.inside && s.scrolls && s.activeSeen, JSON.stringify(s));
    s = await key("Home");
    assert.ok(s.activeSeen, JSON.stringify(s));
    await key("Escape");
  });
  await test("Escape closes a dialog, and only the dialog", async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await section(10); // stream filters
    await page.locator("main button").filter({ hasText: "فلتر جديد" }).first().click();
    const name = page.getByPlaceholder("فلتري");
    await name.waitFor();
    await page.keyboard.press("Escape");
    await name.waitFor({ state: "detached", timeout: 2000 });
    assert.ok(await page.locator(NAV).first().isVisible(), "settings are still on screen");
  });
  await test("no errors on the page", () => assert.deepEqual(app.errors.filter((e) => e.startsWith("pageerror")), []));
} finally {
  await app.close();
  await browser.close();
  server.stop();
}
process.exit(failed ? 1 : 0);
