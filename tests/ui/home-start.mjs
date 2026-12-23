// How the home screen starts on a slow network. With every answer held back for
// 30 seconds, a second start must draw the banner (picture and name), Continue
// Watching and the rows from the disk within a second or so; a first start must
// show a real title as soon as one is known; a poster that fails keeps trying by
// itself; and nothing that is already drawn may change its picture.
//
//   pnpm build && node tests/ui/home-start.mjs
import { open } from "./harness.mjs";
import { fakeNetwork } from "./fake-network.mjs";

const SLOW = 30_000;
const isFont = (u) => /fonts\.|fontshare/.test(u);
let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}
const ms = (v) => (v == null ? "never" : `${Math.round(v)} ms`);

/** Runs in the page from its first moment and notes when things appear. */
function recorder() {
  const rec = (window.__rec = { mounted: null, name: null, picture: null, cw: null, posters: null, pictures: {}, titles: [], empty: 0 });
  const shown = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.3) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const drawn = (img) => img.complete && img.naturalWidth > 0 && shown(img);
  const tick = () => {
    const now = performance.now();
    if (rec.mounted == null && document.getElementById("root")?.childElementCount) rec.mounted = now;
    const hero = document.querySelector('[data-scroll-anchor="hero"]');
    if (hero) {
      const big = [...hero.querySelectorAll("img")].filter((i) => i.getBoundingClientRect().width > innerWidth * 0.6 && drawn(i));
      if (big.length && rec.picture == null) rec.picture = now;
      const h2 = [...hero.querySelectorAll("h2")].find((h) => h.textContent.trim() && shown(h));
      if (h2 && rec.titles.at(-1) !== h2.textContent) rec.titles.push(h2.textContent);
      const logo = [...hero.querySelectorAll("img[alt]")].some((i) => i.alt && drawn(i));
      if ((h2 || logo) && rec.name == null) rec.name = now;
    }
    const cw = document.querySelector('[data-scroll-anchor="cw"]');
    if (cw) {
      const cards = [...cw.querySelectorAll(".harbor-poster")].filter(shown);
      if (!cards.length && rec.mounted != null && /لا شيء قيد/.test(cw.textContent)) rec.empty++;
      let ready = cards.length > 0;
      cards.forEach((card, i) => {
        const pics = [...card.querySelectorAll("img")].filter(drawn);
        const face = pics.map((p) => p.dataset.pic ?? p.currentSrc).join(" + ");
        if (!face) ready = false;
        else if ((rec.pictures[i] ??= []).at(-1) !== face) rec.pictures[i].push(face);
      });
      if (ready && rec.cw == null) rec.cw = now;
    }
    const posters = [...document.querySelectorAll('[data-scroll-anchor="top10"] .harbor-poster, [data-scroll-anchor^="row:"] .harbor-poster')].filter(shown);
    rec.seen = posters.length;
    rec.filled = posters.filter((p) => [...p.querySelectorAll("img")].some(drawn)).length;
    if (posters.length >= 10 && rec.filled === posters.length) rec.posters ??= now;
    else rec.posters = null;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const read = (app) => app.page.evaluate(() => {
  const r = window.__rec;
  const since = (v) => (v == null || r.mounted == null ? null : v - r.mounted);
  return { ...r, name: since(r.name), picture: since(r.picture), cw: since(r.cw), posters: since(r.posters) };
});
const settings = { tmdbKey: "test" };

/** An app that has never seen the network: nothing is saved yet. */
async function fresh(net, o = {}) {
  net.fail = () => true;
  const app = await open({ width: 1920, height: 1080, route: net.route, settings, storage: net.signedIn, ...o });
  await app.context.addInitScript(recorder);
  net.fail = () => false;
  return app;
}
const restart = async (app, wait) => {
  await app.page.reload({ waitUntil: "commit" });
  await app.page.waitForTimeout(wait);
  return read(app);
};

{
  // A tall window, so the first rows are on screen together with the banner.
  const net = fakeNetwork();
  const app = await fresh(net, { height: 2300 });

  // First start: lists answer, everything asked per title is stuck.
  net.delay = (u) => (/themoviedb\.org\/3\/(movie|tv)\/\d+/.test(u) ? SLOW : 0);
  let r = await restart(app, 6000);
  check("first start: a real title and picture without waiting for details", r.picture != null && r.name != null && r.picture < 2500 && r.name < 2500, `picture ${ms(r.picture)}, name ${ms(r.name)}`);
  await app.page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/first.png` : undefined }).catch(() => {});

  // An ordinary start, long enough to save what it showed.
  net.delay = () => 0;
  await restart(app, 12_000);

  // Second start with the whole network stuck.
  net.requests.length = 0;
  net.delay = (u) => (isFont(u) ? 0 : SLOW);
  r = await restart(app, 1200);
  if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/second.png` });
  await app.page.waitForTimeout(4000);
  r = await read(app);
  check("second start, network stuck: banner picture within 1 s", r.picture != null && r.picture <= 1000, ms(r.picture));
  check("second start, network stuck: banner name within 1 s", r.name != null && r.name <= 1000, ms(r.name));
  check("second start, network stuck: Continue Watching within 1 s", r.cw != null && r.cw <= 1000, ms(r.cw));
  check("second start, network stuck: every visible poster within 1.5 s", r.posters != null && r.posters <= 1500, `${ms(r.posters)}, ${r.filled} of ${r.seen}`);
  check("second start: Continue Watching never says it is empty", r.empty === 0, `${r.empty} frames`);

  // Second start with an ordinary network (answers after 0.3 to 1.2 s).
  net.delay = (u) => (u.includes("cinemeta") ? 1200 : 300);
  r = await restart(app, 9000);
  const changes = Object.values(r.pictures).map((p) => p.length);
  check("Continue Watching is drawn once, no picture changes", changes.length >= 5 && changes.every((n) => n === 1), `pictures per card: ${changes.join(" ")}`);
  check("the banner keeps the title on screen while it refreshes", new Set(r.titles).size <= 1, r.titles.join(" → "));
  const originals = net.requests.filter((u) => /\/t\/p\/original\/b/.test(u)).length;
  check("no original-size banner picture on a 1920 window", originals === 0, `${originals} requests`);

  // Web fonts are a decoration: the interface may not wait for them.
  net.delay = (u) => (isFont(u) ? SLOW : 0);
  await app.page.reload({ waitUntil: "commit" });
  await app.page.waitForTimeout(3000);
  r = await app.page.evaluate(() => window.__rec?.mounted ?? null);
  check("the interface starts without waiting for web fonts", r != null && r < 2000, ms(r));
  await app.close();
}

{
  // The picture's size follows the window.
  for (const [width, want] of [[1280, "w1280"], [1920, "w1920"], [2560, "original"]]) {
    const net = fakeNetwork();
    const app = await fresh(net, { width, height: Math.round((width * 9) / 16) });
    net.requests.length = 0;
    await restart(app, 5000);
    const sizes = [...new Set(net.requests.map((u) => u.match(/\/t\/p\/(\w+)\/b/)?.[1]).filter((s) => s && !["w300", "w780"].includes(s)))];
    check(`banner size on a ${width} px window`, sizes.join() === want, sizes.join() || "none");
    await app.close();
  }
}

{
  // Posters: one that keeps failing for 20 s comes back without a hover, and
  // one whose connection never answers is fetched another way.
  const net = fakeNetwork();
  const app = await fresh(net, { height: 2300 });
  const until = Date.now() + 20_000;
  const id = (u) => Number(u.match(/\/p(\d+)\.png/)?.[1] ?? 0);
  net.fail = (u) => id(u) % 3 === 0 && id(u) > 0 && Date.now() < until;
  net.delay = (u, req) => (id(u) % 3 === 1 && req.resource ? 120_000 : 0);
  await restart(app, 14_000);
  let r = await read(app);
  check("a poster whose connection hangs is fetched another way", r.seen > 10 && r.filled >= Math.floor(r.seen * 0.6), `${r.filled} of ${r.seen} after 14 s`);
  await app.page.waitForTimeout(24_000);
  r = await read(app);
  check("a poster that failed for 20 s fills in by itself", r.seen > 10 && r.filled === r.seen, `${r.filled} of ${r.seen}`);
  await app.close();
}

process.exit(failed ? 1 : 0);
