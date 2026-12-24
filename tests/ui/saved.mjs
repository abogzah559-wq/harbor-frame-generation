// The saved mark: watching a title does not save it, one click on the mark takes
// a title off the watchlist and leaves it in the history, and it stays off after a
// restart. A history full of marks can be cleared at once, also after a failure.
// A list that has not come yet, or cannot be had, is not called empty.
//
//   pnpm build && node tests/ui/saved.mjs [--shots=<dir>]
import { strict as assert } from "node:assert";
import { ARABIC, leftInEnglish } from "./english.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { chromium, open, serve } from "./harness.mjs";

const shots = process.argv.find((a) => a.startsWith("--shots="))?.slice(8);
const HOUR = 3_600_000;
const json = (result) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ result }) });
const PLAYED = { removed: true, temp: true };
const SAVED = { removed: false, temp: false };
const title = (n) => `عمل رقم ${n}`;

/** A title of the library, last watched `i` hours ago; `state` null: never watched. */
function item(i, flags, state = { timeOffset: 1_800_000, duration: 6_000_000 }) {
  const at = new Date(Date.now() - (i + 1) * HOUR).toISOString();
  const _id = `tt810000${String(i).padStart(2, "0")}`;
  return {
    _id,
    type: i % 3 === 2 ? "series" : "movie",
    name: title(i + 1),
    poster: `https://pics.test/poster/${900 + i}.png`,
    state: { timeOffset: 0, duration: 0, flaggedWatched: 0, video_id: i % 3 === 2 ? `${_id}:1:1` : _id, lastWatched: at, ...state },
    ...flags,
    _ctime: at,
    _mtime: at,
  };
}

const server = await serve();
const browser = await chromium.launch();

/** The app on the history of an account that has these titles. */
async function account(items, { size = [1280, 720], storage = {}, fail } = {}) {
  const library = new Map(items.map((i) => [i._id, i]));
  const net = fakeNetwork();
  if (fail) net.fail = fail;
  const writes = [];
  net.extra = (address, req) => {
    const { hostname, pathname } = new URL(address);
    if (hostname !== "api.strem.io") return null;
    const body = JSON.parse(req.body ?? "{}");
    if (pathname.endsWith("datastoreMeta")) return json([...library.values()].map((i) => [i._id, i._mtime]));
    if (pathname.endsWith("datastoreGet")) return json(body.ids.flatMap((id) => library.get(id) ?? []));
    if (!pathname.endsWith("datastorePut")) return null;
    writes.push(body.changes);
    for (const change of body.changes) library.set(change._id, change);
    return json({ success: true });
  };
  const app = await open({ server, browser, width: size[0], height: size[1], route: net.route, settings: { tmdbKey: "test" }, storage: { ...net.signedIn, ...storage } });
  const { page } = app;
  const tab = async (key) => {
    await app.goto("library");
    await page.getByRole("button", { name: ARABIC[key], exact: true }).first().click();
    await page.waitForTimeout(1200);
  };
  const history = () => tab("library.history");
  await history();
  return {
    app,
    page,
    net,
    library,
    writes,
    history,
    watchlist: () => tab("Watchlist"),
    restart: async () => {
      await page.reload({ waitUntil: "domcontentloaded" });
      await history();
    },
    marks: page.getByRole("button", { name: ARABIC["Remove from watchlist"], exact: true }),
    card: (name) => page.locator(".group", { has: page.getByText(name, { exact: true }) }).filter({ visible: true }).last(),
    offer: page.locator("[data-saved-marks]"),
    shot: (name) => shots && page.screenshot({ path: `${shots}/${name}-${size[0]}.png` }),
    flags: (n) => {
      const { removed, temp } = library.get(items[n - 1]._id);
      return { removed, temp };
    },
  };
}
const cards = (a) => a.page.getByText(/^عمل رقم \d+$/).filter({ visible: true }).count();
const button = (a, key) => a.offer.getByRole("button", { name: ARABIC[key], exact: true });

// An account whose titles were only watched.
{
  const a = await account(Array.from({ length: 12 }, (_, i) => item(i, PLAYED)));
  assert.equal(await cards(a), 12, "the history shows what was watched");
  assert.deepEqual([await a.marks.count(), await a.offer.count()], [0, 0], "nothing is marked as saved");
  await a.card(title(1)).click({ button: "right" });
  await a.page.getByText(ARABIC["Mark as watched"], { exact: true }).first().click();
  await a.page.waitForTimeout(800);
  assert.equal(a.library.get("tt81000000").state.flaggedWatched, 1, "the film is marked as watched");
  assert.deepEqual(a.flags(1), PLAYED, "and not as saved");
  await a.restart();
  assert.equal(await a.marks.count(), 0, "nor after a restart");
  await a.shot("only-watched");
  await a.app.close();
}

// Some are saved: each mark is a button.
{
  const local = { id: "tmdb:movie:1003", type: "movie", name: "فيلم رقم 3", addedAt: 1 };
  const a = await account(
    [...Array.from({ length: 12 }, (_, i) => item(i, i < 3 ? SAVED : PLAYED)), item(12, SAVED, { timeOffset: 0 })],
    { storage: { "harbor.watchlist.v1": JSON.stringify([local]) } },
  );
  const mark = (n) => a.card(title(n)).getByRole("button", { name: ARABIC["Remove from watchlist"], exact: true });
  assert.deepEqual([await a.marks.count(), await a.offer.count()], [3, 0]);
  const box = await mark(1).boundingBox();
  assert.ok(box.width >= 36 && box.height >= 36, `large enough to hit: ${box.width}×${box.height}`);
  assert.equal(await mark(1).getAttribute("title"), ARABIC["Remove from watchlist"]);
  await mark(1).hover();
  await a.shot("some-saved");
  await mark(1).click();
  assert.equal(await a.marks.count(), 2, "one click takes the mark off");
  for (let i = 0; i < 8 && !(await mark(2).evaluate((el) => el === document.activeElement)); i++) await a.page.keyboard.press("Tab");
  const outline = (n) => mark(n).evaluate((el) => getComputedStyle(el).outlineStyle);
  assert.deepEqual([await outline(2), await outline(3)], ["solid", "none"], "the keyboard reaches the mark, and shows it");
  await a.shot("mark-focused");
  await a.page.keyboard.press("Enter");
  await a.page.waitForTimeout(800);
  assert.equal(await a.marks.count(), 1, "and so does Enter");
  assert.equal(await cards(a), 12, "the titles are still in the history, and none was opened");
  assert.deepEqual([a.flags(1), a.flags(2), a.flags(3)], [PLAYED, PLAYED, SAVED]);
  assert.equal(a.library.get("tt81000000").state.timeOffset, 1_800_000, "with the place where it stopped");
  await a.restart();
  assert.deepEqual([await a.marks.count(), await mark(3).count()], [1, 1], "still off after a restart");
  a.net.fail = (u) => u.includes("datastorePut");
  await mark(3).click();
  const told = a.page.getByText(ARABIC["Couldn't take it off the watchlist. Check your connection and try again."]);
  await told.waitFor({ timeout: 5000 });
  assert.equal(await mark(3).count(), 1, "the mark is back when it could not be taken off, and it is said why");
  await a.shot("one-failed");
  // The same from the menu of a card.
  await a.page.waitForTimeout(6500);
  assert.equal(await told.count(), 0);
  await a.card(title(3)).click({ button: "right" });
  await a.page.getByText(ARABIC["Remove from watchlist"], { exact: true }).last().click();
  await told.waitFor({ timeout: 15_000 });
  assert.equal(await mark(3).count(), 1, "the menu says it too");
  a.net.fail = () => false;

  await a.watchlist();
  const onDevice = a.card(local.name);
  assert.equal(await onDevice.count(), 1);
  await onDevice.hover();
  await onDevice.getByRole("button", { name: ARABIC["Remove from library"], exact: true }).click();
  await a.shot("watchlist");
  await onDevice.getByRole("button", { name: ARABIC["Confirm remove from library"], exact: true }).click();
  await a.page.waitForTimeout(500);
  assert.equal(await onDevice.count(), 0, "a title that is only on this device can be removed");
  assert.equal(await a.card(title(13)).count(), 1, "the other one stays");
  await a.restart();
  await a.watchlist();
  assert.equal(await onDevice.count(), 0, "for good");
  await a.app.close();
}

// Everything watched is marked as saved, as after the old fault.
for (const size of [[1280, 720], [1920, 1080]]) {
  const watched = Array.from({ length: 24 }, (_, i) => item(i, SAVED));
  const a = await account([...watched, item(24, SAVED, { timeOffset: 0 })], { size });
  if (size[0] === 1280) {
    const kept = await account(watched);
    await button(kept, "Keep them").click();
    assert.deepEqual([await kept.marks.count(), await kept.offer.count(), kept.writes.length], [24, 0, 0], "who saved them can say so");
    await kept.restart();
    assert.deepEqual([await kept.marks.count(), await kept.offer.count()], [24, 0], "and is not asked again");
    await kept.app.close();
  }
  assert.equal(await a.marks.count(), 24);
  assert.equal(await a.offer.getAttribute("data-saved-marks"), "offer");
  await a.shot("spoiled");
  const height = async () => Math.round((await a.offer.boundingBox()).height);
  const first = await height();
  const focusInside = () => a.offer.evaluate((el) => el.contains(document.activeElement));
  await button(a, "Take them all off").click();
  await a.shot("spoiled-ask");
  assert.deepEqual([await height(), await focusInside()], [first, true], "the bar keeps its height, and the focus");
  assert.deepEqual(await leftInEnglish(a.page), []);
  await button(a, "Cancel").click();
  assert.deepEqual([await height(), await focusInside()], [first, true], "also after Cancel");
  assert.deepEqual([await a.marks.count(), a.writes.length], [24, 0], "nothing happens before it is confirmed");

  a.net.fail = (u) => u.includes("datastorePut");
  await button(a, "Take them all off").click();
  await button(a, "Yes, take them off").click();
  await button(a, "Try again").waitFor({ timeout: 5000 });
  assert.equal(await a.marks.count(), 24, "the marks are back when it failed");
  await a.shot("spoiled-failed");
  assert.deepEqual([await height(), await focusInside()], [first, true], "and after a failure");
  a.net.fail = () => false;
  await button(a, "Try again").click();
  await a.offer.waitFor({ state: "detached", timeout: 5000 });
  await a.shot("cleared");
  assert.equal(a.writes.length, 1, "one request for all of them");
  assert.deepEqual([await a.marks.count(), await cards(a)], [0, 24], "no marks, the same history");
  assert.ok(watched.every((w, i) => a.flags(i + 1).temp && a.library.get(w._id).state.timeOffset === w.state.timeOffset));
  await a.restart();
  assert.deepEqual([await a.marks.count(), await a.offer.count()], [0, 0], "nor after a restart");
  await a.watchlist();
  assert.deepEqual([await cards(a), await a.card(title(25)).count()], [1, 1], "what was not watched is still saved");
  assert.deepEqual(a.app.errors.filter((e) => e.startsWith("pageerror")), []);
  await a.app.close();
}
// The library cannot be reached at first, and then it can.
{
  const a = await account([item(0, PLAYED), item(1, SAVED, { timeOffset: 0 })], { fail: (u) => u.includes("datastore") });
  const says = (key) => a.page.getByRole("heading", { name: ARABIC[key], exact: true }).filter({ visible: true }).count();
  assert.deepEqual([await says("Couldn't connect"), await says("Nothing watched yet"), await cards(a)], [1, 0, 0], "the history was not reached: it is not empty");
  await a.shot("history-unreached");
  await a.watchlist();
  assert.deepEqual([await says("Couldn't connect"), await says("Your watchlist is empty"), await cards(a)], [1, 0, 0], "nor is the watchlist");
  a.net.fail = () => false;
  await a.page.getByRole("button", { name: ARABIC.Retry, exact: true }).click();
  await a.card(title(2)).waitFor({ timeout: 5000 });
  assert.equal(await says("Couldn't connect"), 0);
  await a.app.close();
}
{
  const a = await account([]);
  const says = (key) => a.page.getByRole("heading", { name: ARABIC[key], exact: true }).filter({ visible: true }).count();
  assert.equal(await says("Nothing watched yet"), 1, "an account that has nothing is told so");
  await a.watchlist();
  assert.equal(await says("Your watchlist is empty"), 1);
  await a.app.close();
}
console.log("saved: ok");
await browser.close();
server.stop();
