// What cards do under the mouse. For each kind of card: 20 frames, 30 ms apart,
// from the moment the mouse arrives. No frame may be darker than the resting card
// by more than 8%, the card grows smoothly, it never touches its neighbours and
// nothing around it cuts it off.
//
//   pnpm build && node tests/ui/collection-hover.mjs
import { inflateSync } from "node:zlib";
import { open } from "./harness.mjs";
import { fakeNetwork, png } from "./fake-network.mjs";

const FRAMES = 20;
const STEP_MS = 30;
const MAX_DARKER = 0.08;
let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}

/** Pixels of a PNG screenshot: { width, height, at(x, y) → [r, g, b] }. */
function decode(file) {
  const width = file.readUInt32BE(16);
  const height = file.readUInt32BE(20);
  const bytes = file[25] === 6 ? 4 : 3;
  const parts = [];
  for (let i = 8; i < file.length; ) {
    const size = file.readUInt32BE(i);
    if (file.toString("latin1", i + 4, i + 8) === "IDAT") parts.push(file.subarray(i + 8, i + 8 + size));
    i += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const line = width * bytes;
  const out = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)];
    for (let x = 0; x < line; x++) {
      const a = x >= bytes ? out[y * line + x - bytes] : 0;
      const b = y ? out[(y - 1) * line + x] : 0;
      const c = x >= bytes && y ? out[(y - 1) * line + x - bytes] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      out[y * line + x] = raw[y * (line + 1) + 1 + x] + guess;
    }
  }
  return { width, height, at: (x, y) => [...out.subarray((y * width + x) * bytes, (y * width + x) * bytes + 3)] };
}
function brightness(img) {
  let sum = 0;
  let n = 0;
  for (let y = 0; y < img.height; y += 2) {
    for (let x = 0; x < img.width; x += 2) {
      const [r, g, b] = img.at(x, y);
      sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      n++;
    }
  }
  return sum / n;
}

/** Runs in the page: holds every animation and puts it where it would be at `t`. */
function clock() {
  const since = new Map();
  window.__at = (t) => {
    for (const a of document.getAnimations()) {
      if (!since.has(a)) {
        if (!(a instanceof CSSTransition)) continue;
        a.pause();
        since.set(a, t);
      }
      a.currentTime = Math.min(t - since.get(a), 10_000);
    }
  };
}

/** Hovers the card and measures it frame by frame. `card`: a locator of the
 *  element that grows; `others`: selector of all cards of its row. */
async function hover(app, card, others) {
  const { page } = app;
  await page.mouse.move(5, 5);
  await card.scrollIntoViewIfNeeded();
  await page.evaluate((el) => el.scrollIntoView({ block: "center" }), await card.elementHandle());
  await page.waitForTimeout(700);
  const rest = await card.boundingBox();
  // two pixels in: the edge itself is antialiased
  const clip = { x: Math.ceil(rest.x) + 2, y: Math.ceil(rest.y) + 2, width: Math.floor(rest.width) - 5, height: Math.floor(rest.height) - 9 };
  const shot = async () => decode(await page.screenshot({ clip, animations: "allow" }));
  const before = brightness(await shot());
  await page.mouse.move(rest.x + rest.width / 2, rest.y + rest.height * 0.4);
  const handle = await card.elementHandle();
  const frames = [];
  let last;
  for (let i = 0; i < FRAMES; i++) {
    const box = await page.evaluate(
      ([el, t, sel]) => {
        window.__at(t);
        const r = el.getBoundingClientRect();
        const hit = [...document.querySelectorAll(sel)].some((o) => {
          if (o === el || o.contains(el) || el.contains(o)) return false;
          const q = o.getBoundingClientRect();
          return q.width > 0 && q.left < r.right - 0.5 && q.right > r.left + 0.5 && q.top < r.bottom - 0.5 && q.bottom > r.top + 0.5;
        });
        // room left before any ancestor that clips cuts the card
        let room = Infinity;
        for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
          const s = getComputedStyle(n);
          const clips = s.overflowX !== "visible" || s.overflowY !== "visible" || /paint|strict|content/.test(s.contain) || s.contentVisibility === "auto";
          if (!clips) continue;
          const q = n.getBoundingClientRect();
          const more = s.overflowX === "visible" ? parseFloat(s.overflowClipMargin) || 0 : 0;
          room = Math.min(room, r.left - q.left + more, q.right - r.right + more, r.top - q.top + more, q.bottom - r.bottom + more);
        }
        return { width: r.width, top: r.top, hit, room };
      },
      [handle, i * STEP_MS, others],
    );
    last = await shot();
    frames.push({ ...box, light: brightness(last) / before });
  }
  if (process.env.SHOTS) {
    const pad = 40;
    await page.screenshot({
      path: `${process.env.SHOTS}/hover-${hover.n = (hover.n ?? 0) + 1}.png`,
      clip: { x: Math.max(0, rest.x - pad), y: Math.max(0, rest.y - pad), width: rest.width + 2 * pad, height: rest.height + 2 * pad },
      animations: "allow",
    });
  }
  return { rest, frames, last, clip };
}

function judge(name, { rest, frames }, grow = 1.045) {
  const darkest = Math.min(...frames.map((f) => f.light));
  check(`${name}: never darker than at rest by more than 8%`, darkest >= 1 - MAX_DARKER, `darkest frame ${Math.round(darkest * 100)}%`);
  const widths = frames.map((f) => f.width);
  const total = widths.at(-1) - rest.width;
  const steps = widths.map((w, i) => w - (i ? widths[i - 1] : rest.width));
  const smooth = grow === 1 ? Math.abs(total) < 0.5 : steps.every((s) => s > -0.05 && s < total * 0.35);
  if (grow !== null) check(`${name}: grows smoothly to ${grow}`, smooth && Math.abs(widths.at(-1) / rest.width - grow) < 0.004, `×${(widths.at(-1) / rest.width).toFixed(3)}, largest step ${Math.round((Math.max(...steps) / (total || 1)) * 100)}%`);
  check(`${name}: does not touch its neighbours, nothing cuts it`, frames.every((f) => !f.hit && f.room >= 0), `room ${Math.round(Math.min(...frames.map((f) => f.room)))} px`);
}

const FACE = ".harbor-tile-face";
const COVER = png(192, 108, (x, y) => [200 + 40 * x, 150 + 40 * y, 90]);
/** Another picture, as bright as the cover: any dip is the swap's own. */
const ANIMATED = png(192, 108, (x, y) => [120, 170 + 40 * y, 200 + 40 * x]);
const image = (body) => ({ status: 200, contentType: "image/png", body });

/** Covers and animations come from here instead of their real hosts. */
function network(gif) {
  const net = fakeNetwork();
  net.extra = (url) => {
    if (/\.gif(\?|$)/i.test(url)) return image(ANIMATED);
    if (/\.(png|jpe?g|webp)(\?|$)/i.test(url) && !/image\.tmdb\.org|pics\.test/.test(url)) return image(COVER);
    return null;
  };
  net.delay = (url) => (/\.gif(\?|$)/i.test(url) ? gif : 0);
  return net;
}
const mine = {
  id: "mine",
  title: "مجموعتي",
  folders: Array.from({ length: 4 }, (_, i) => ({
    id: `f${i}`,
    title: `مجلد ${i}`,
    coverImageUrl: `https://art.test/cover${i}.png`,
    focusGifUrl: `https://art.test/moving${i}.gif`,
    tileShape: "LANDSCAPE",
    hideTitle: true,
    sources: [],
  })),
};
async function start(gif, o = {}) {
  const net = network(gif);
  const app = await open({
    width: 1600,
    height: 1000,
    route: net.route,
    settings: { tmdbKey: "test", homeRows: { order: [], hidden: [], renamed: {}, numerals: [], heroSource: null, customSources: [mine] } },
    storage: net.signedIn,
    ...o,
  });
  await app.page.evaluate(clock);
  await app.page.waitForSelector('[data-scroll-anchor="cw"] .harbor-poster img');
  await app.page.waitForTimeout(3000);
  return app;
}
/** The nth picture tile of the home row with this title. */
async function tile(app, title, n = 1) {
  const main = app.page.locator("main").first();
  await main.evaluate((el) => el.scrollTo(0, 0));
  for (let i = 0; i < 40; i++) {
    const row = main.locator("div.min-w-0.flex-col", { has: app.page.getByRole("heading", { name: title, exact: true }) }).last();
    if ((await row.locator(FACE).count()) > n) return row.locator(FACE).nth(n);
    await main.evaluate((el) => el.scrollBy(0, 500));
    await app.page.waitForTimeout(250);
  }
  throw new Error(`row "${title}" not found`);
}

{
  const app = await start(120);
  const { page } = app;
  judge("genre tile", await hover(app, await tile(app, "التصنيفات"), FACE));
  judge("anime tile", await hover(app, await tile(app, "الأنمي"), FACE));
  judge("tile with a picture from its list", await hover(app, await tile(app, "اكتشف"), FACE));

  // The user's own animation: above the cover once it can be painted.
  const card = await tile(app, "مجموعتي");
  const r = await hover(app, card, FACE);
  judge("tile with the user's animation", r);
  const [red, , blue] = r.last.at(r.last.width >> 1, r.last.height >> 1);
  check("the user's animation shows above the cover", blue > red, `rgb ${r.last.at(r.last.width >> 1, r.last.height >> 1)}`);
  const cover = await card.locator("img").first().evaluate((i) => getComputedStyle(i).opacity);
  check("the cover stays underneath", cover === "1", `opacity ${cover}`);

  judge("continue watching", await hover(app, page.locator('[data-scroll-anchor="cw"] .harbor-poster').nth(1), '[data-scroll-anchor="cw"] .harbor-poster'));
  judge("poster", await hover(app, page.locator('[data-scroll-anchor^="row:"] .harbor-lift > .harbor-poster').nth(2), '[data-scroll-anchor^="row:"] .harbor-lift > .harbor-poster'));

  // Top 10 posters also turn toward their number, so their outline has its own size.
  judge("top 10 poster", await hover(app, page.locator('[data-scroll-anchor="top10"] .harbor-rank-poster').nth(2), '[data-scroll-anchor="top10"] .harbor-rank-poster'), null);

  // At the very edge of a card the mouse stays on it: no jumping back and forth.
  await page.evaluate(() => (window.__at = () => {}));
  const box = await card.boundingBox();
  await page.evaluate((el) => {
    window.__left = 0;
    el.closest("button").addEventListener("mouseleave", () => window.__left++);
  }, await card.elementHandle());
  await page.mouse.move(5, 5);
  await page.waitForTimeout(500);
  await page.evaluate((el) => el.scrollIntoView({ block: "center" }), await card.elementHandle());
  await page.waitForTimeout(400);
  const now = (await card.boundingBox()) ?? box;
  await page.mouse.move(now.x + now.width / 2, now.y + now.height - 0.6);
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(60);
    await page.mouse.move(now.x + now.width / 2 + i, now.y + now.height - 0.6);
  }
  check("the mouse on a card's edge does not make it jump", (await page.evaluate(() => window.__left)) === 0);
  await app.close();
}

{
  // An animation that never arrives changes nothing.
  const app = await start(120_000);
  judge("genre tile, animation never loads", await hover(app, await tile(app, "التصنيفات"), FACE));
  // The collections pages: a row, and the grid behind it, whose cells are
  // skipped while off screen.
  await app.goto("hub");
  const shown = app.page.locator(`${FACE}:visible`);
  await shown.locator("img").first().waitFor();
  judge("collection tile in a row", await hover(app, shown.nth(1), FACE));
  await app.page.getByRole("button", { name: "عرض الكل" }).locator("visible=true").first().click();
  await app.page.waitForTimeout(1500);
  await shown.locator("img").first().waitFor();
  judge("collection tile in a grid", await hover(app, shown.nth(1), FACE));
  await app.close();
}

{
  // Rows that stand close together: the one above reaches down past its cards,
  // but the title below it, which opens all of its list, takes the mouse.
  const app = await start(0);
  await app.goto("kids");
  const titles = app.page.locator(".harbor-row-track:visible").locator("xpath=../preceding-sibling::*//h3/button");
  await titles.nth(1).waitFor();
  await app.page.waitForTimeout(1500);
  const n = await titles.count();
  let covered = 0;
  for (let i = 0; i < n; i++) {
    covered += await titles.nth(i).evaluate((b) => {
      b.scrollIntoView({ block: "center" });
      const r = b.getBoundingClientRect();
      let missed = 0;
      for (let y = r.top + 1; y < r.bottom; y += 2) if (!b.contains(document.elementFromPoint(r.left + r.width / 2, y))) missed += 2;
      return missed;
    });
  }
  check("titles of close rows are free over their whole height", n >= 2 && covered === 0, `${n} titles, ${covered} px covered`);
  const box = await titles.nth(1).boundingBox();
  const name = await titles.nth(1).evaluate((b) => b.firstChild.textContent);
  await app.page.mouse.click(box.x + box.width / 2, box.y + 3);
  const opened = await app.page
    .waitForFunction((name) => [...document.querySelectorAll("main h1, main h2")].some((h) => h.textContent === name && h.checkVisibility()), name, { timeout: 5000 })
    .then(() => true, () => false);
  check("a click on the title's upper edge opens its list", opened);
  await app.close();
}

{
  const app = await start(120, { reducedMotion: true });
  judge("less motion: tile", await hover(app, await tile(app, "التصنيفات"), FACE), 1);
  await app.close();
}

process.exit(failed ? 1 : 0);
