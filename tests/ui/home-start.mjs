// How the home screen starts on a slow network. With every answer held back for
// 30 seconds, a second start must draw the banner (picture and name), Continue
// Watching and the rows from the disk within a second or so; a first start must
// show a real title as soon as one is known; a poster that fails keeps trying by
// itself; and nothing that is already drawn may change its picture. What was saved
// is only replaced by something better: not because the network is down, not by a
// cropped poster, and never by what belongs to another profile.
//
//   pnpm build && node tests/ui/home-start.mjs [part]   (parts: the calls of part())
import { open } from "./harness.mjs";
import { fakeNetwork } from "./fake-network.mjs";

const SLOW = 30_000;
const isFont = (u) => /fonts\.|fontshare/.test(u);
let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}
const only = process.argv[2];
const part = async (name, run) => {
  if (!only || only === name) await run();
};
const ms = (v) => (v == null ? "never" : `${Math.round(v)} ms`);

/** Runs in the page from its first moment and notes when things appear. */
function recorder() {
  const rec = (window.__rec = { mounted: null, name: null, picture: null, cw: null, posters: null, pictures: {}, titles: [], empty: 0, tallHero: 0, tallCw: 0 });
  const shown = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.3) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  };
  const tall = (img) => img.naturalHeight > img.naturalWidth; // a poster
  const drawn = (img) => img.complete && img.naturalWidth > 0 && shown(img);
  const tick = () => {
    const now = performance.now();
    if (rec.mounted == null && document.getElementById("root")?.childElementCount) rec.mounted = now;
    const hero = document.querySelector('[data-scroll-anchor="hero"]');
    if (hero) {
      const wide = (e) => e.getBoundingClientRect().width > innerWidth * 0.6;
      const big = [...hero.querySelectorAll("img")].filter((i) => wide(i) && drawn(i));
      // A poster that stands in: its colours, on a canvas (components/poster-backdrop.tsx).
      const colours = [...hero.querySelectorAll("canvas")].filter((c) => wide(c) && shown(c));
      if (big.length + colours.length && rec.picture == null) rec.picture = now;
      rec.tallNow = big.filter(tall).length + colours.length;
      rec.tallHero += rec.tallNow;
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
        if (pics.some((p) => tall(p) && p.getBoundingClientRect().width > 100)) rec.tallCw++;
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

await part("start", async () => {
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
});

await part("size", async () => {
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
});

await part("posters", async () => {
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
});

/** The titles of all slides, by stepping through them: a slide comes when its
 *  picture is there. */
const slides = (app) => app.page.evaluate(async () => {
  const hero = document.querySelector('[data-scroll-anchor="hero"]');
  const now = () => hero.querySelector('[data-slide="0"] h2')?.textContent.replaceAll("ـ", "").trim() ?? "";
  const dots = [...hero.querySelectorAll("button[aria-label]")].filter((b) => /\d$/.test(b.ariaLabel));
  const out = new Set([now()]);
  for (const dot of dots) {
    const was = now();
    dot.click();
    for (let i = 0; i < 60 && now() === was; i++) await new Promise((r) => setTimeout(r, 50));
    out.add(now());
  }
  return [...out].filter(Boolean).sort();
});
const savedSlides = (app) => app.page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => k.startsWith("harbor.home.hero.v2"));
  return JSON.parse(localStorage.getItem(key) ?? "{}").slides?.map((s) => s.meta.name).sort() ?? [];
});
const same = (a, b) => a.length > 0 && a.join() === b.join();
/** The lists the banner is made of. */
const isList = (u) => /\/trending\/|with_original_language=ja/.test(u);
/** From now on those lists have other titles. */
const renamed = (net) => (u) => {
  if (!isList(u)) return null;
  const r = net.answer(new URL(u), { url: u });
  return { ...r, body: r.body.replaceAll("رقم", "جديد") };
};
const isNew = (list) => list.filter((n) => n.includes("جديد")).length >= list.length - 1 && list.length >= 4;

await part("offline", async () => {
  // No network at the second start: the saved banner stays, whatever the rows
  // on disk could offer, and the lists are asked for again when it is back.
  const net = fakeNetwork();
  const app = await fresh(net);
  await restart(app, 12_000);
  const before = await savedSlides(app);
  net.extra = renamed(net);
  net.fail = () => true;
  await restart(app, 9000);
  const during = await slides(app);
  check("no network: the saved banner stays", before.length >= 4 && same(before, during), `${before.length} slides, ${during.filter((n) => before.includes(n)).length} still there`);
  net.fail = () => false;
  await app.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await app.page.waitForTimeout(4000);
  const after = await slides(app);
  check("the network is back: a new banner without a restart", isNew(after), after.join(" · "));
  await app.close();
});

await part("slow lists", async () => {
  // The banner's lists take 18 s, everything else is quick. Going through the
  // slides to read their names takes some seconds of its own.
  const net = fakeNetwork();
  const app = await fresh(net);
  await restart(app, 12_000);
  const before = await savedSlides(app);
  net.extra = renamed(net);
  net.delay = (u) => (isList(u) ? 18_000 : 0);
  await restart(app, 7000);
  const during = await slides(app);
  check("lists slower than 6 s: the saved banner stays", same(before, during), `${during.filter((n) => before.includes(n)).length} of ${before.length} still there`);
  await app.page.waitForTimeout(14_000);
  const after = await slides(app);
  check("lists slower than 6 s: they still make the new banner", isNew(after), after.join(" · "));
  await app.close();
});

await part("wide", async () => {
  // Where a wide picture belongs, the poster is a stand-in for one that cannot
  // be had, not for one that is still on its way.
  const net = fakeNetwork();
  const isWide = (u) => /\/b\d+\.png|pics\.test\/(first|final)/.test(u);
  const app = await fresh(net, { height: 2300 });
  net.fail = isWide;
  let r = await restart(app, 9000);
  check("no wide picture to be had: the posters stand in", r.tallNow > 0 && r.tallCw > 0, `banner ${r.tallNow}, Continue Watching ${r.tallCw} frames`);
  // Now the posters are on disk and the wide pictures are not.
  net.fail = () => false;
  net.delay = (u) => (isWide(u) ? 2500 : 0);
  r = await restart(app, 8000);
  check("wide pictures on their way: the banner never shows a cropped poster", r.picture != null && r.tallHero === 0, `${r.tallHero} frames`);
  check("wide pictures on their way: no card keeps a cropped poster", r.cw != null && r.tallCw === 0, `${r.tallCw} frames`);
  await app.close();

  const other = await fresh(net, { height: 2300 });
  net.delay = () => 0;
  net.fail = isWide;
  await restart(other, 7000);
  net.fail = () => false;
  await other.page.waitForTimeout(11_000);
  const [hero, cards] = await other.page.evaluate(async () => {
    window.__rec.tallCw = 0;
    await new Promise((r) => setTimeout(r, 200));
    return [window.__rec.tallNow, window.__rec.tallCw];
  });
  check("wide pictures that could not be had replace the posters by themselves", hero === 0 && cards === 0, `banner ${hero}, Continue Watching ${cards}`);
  await other.close();
});

await part("profiles", async () => {
  // Two profiles with an account each, and a library that stops answering.
  const net = fakeNetwork();
  const other = net.library.map((i, n) => ({ ...i, _id: `tt810000${n}`, name: `Other ${n}`, state: { ...i.state, video_id: `tt810000${n}` } }));
  let silent = null;
  net.extra = async (u, req) => {
    if (!u.includes("api.strem.io")) return null;
    const body = JSON.parse(req.body ?? "{}");
    if (body.authKey === silent) await new Promise((r) => setTimeout(r, SLOW).unref());
    if (body.authKey !== "other") return null;
    if (u.endsWith("datastoreMeta")) return { status: 200, contentType: "application/json", body: JSON.stringify({ result: other.map((i) => [i._id, i._mtime]) }) };
    if (u.endsWith("datastoreGet")) return { status: 200, contentType: "application/json", body: JSON.stringify({ result: other }) };
    return null;
  };
  const soon = Date.now() + 3_600_000; // newer than any saved list
  const local = (id, name) => [id, { id, type: "movie", name, positionMs: 60_000, durationMs: 600_000, t: soon }];
  const app = await fresh(net, {
    storage: {
      ...net.signedIn,
      "harbor.profiles.v1": JSON.stringify({ profiles: [{ id: "p1", name: "الأول", color: "#c33" }, { id: "p2", name: "الثاني", color: "#33c" }], activeId: "p1" }),
      "harbor.auth.p2": JSON.stringify({ authKey: "other", user: { _id: "u2", email: "" } }),
      "harbor.localcw.v1": JSON.stringify(Object.fromEntries([local("iptv:7", "Channel 7"), local("tt8200001", "Local 1")])),
    },
  });
  const choose = async (name) => {
    await app.page.locator('button[aria-label="الأول"], button[aria-label="الثاني"]').first().dispatchEvent("click");
    await app.page.locator("button:not([aria-label])", { hasText: name }).first().dispatchEvent("click");
  };
  const saved = (scope) => app.page.evaluate((k) => JSON.parse(localStorage.getItem(`harbor.home.cw.v1:${k}`) ?? "{}").items?.map((i) => i.name) ?? [], scope);
  const shown = () => app.page.evaluate(() => [...document.querySelectorAll('[data-scroll-anchor="cw"] [data-card-text] .fit-text:first-child')].map((c) => c.textContent.replaceAll("ـ", "")));
  const all = (list, word) => list.length >= 6 && list.filter((n) => n.includes(word)).length === 6;
  await restart(app, 6000);
  await choose("الثاني");
  await app.page.waitForTimeout(5000);
  const first = [await saved("p1:u1"), await saved("p2:u2")];
  check("each profile has its own saved Continue Watching", all(first[0], "Library") && all(first[1], "Other"), first.map((l) => l.join(", ")).join(" | "));
  silent = "test";
  await choose("الأول");
  // The library is still silent. A name nobody translates shows after 700 ms.
  await app.page.waitForTimeout(1000);
  const now = await shown();
  check("back to the first profile: its own list, not the other one's", all(now, "Library") && !now.some((n) => n.includes("Other")), now.join(", "));
  await app.page.waitForTimeout(2000);
  const kept = await saved("p1:u1");
  check("the other profile's list is not saved as its own", all(kept, "Library"), kept.join(", "));
  await restart(app, 2500);
  const next = await shown();
  check("a start without the library: films watched here are in Continue Watching, live channels are not", all(next, "Library") && next.some((n) => /Local/.test(n)) && !next.some((n) => /Channel/.test(n)), next.join(", "));
  await app.close();
});

await part("lists", async () => {
  // A row made from the user's list: kept while the service is down, gone once
  // the user has emptied the list.
  const net = fakeNetwork();
  let list = [1, 2, 3, 4, 5].map((i) => ({ type: "movie", listed_at: "", movie: { title: `Listed ${i}`, year: 2026, ids: { tmdb: 1000 + i, imdb: `tt${7001000 + i}` } } }));
  let down = false;
  net.extra = (u) => {
    if (!u.includes("api.trakt.tv")) return null;
    if (down) return { status: 599, body: "" };
    return { status: 200, contentType: "application/json", body: JSON.stringify(u.includes("/sync/watchlist") ? list : []) };
  };
  const session = { accessToken: "a", refreshToken: "r", createdAt: Math.floor(Date.now() / 1000), expiresIn: 7_776_000, username: "someone" };
  const app = await fresh(net, { height: 2300, storage: { ...net.signedIn, "harbor.trakt.session.v1.p1": JSON.stringify(session) } });
  const row = () => app.page.evaluate(() => !!document.querySelector('[data-scroll-anchor="row:trakt-watchlist"]'));
  const seen = [];
  await restart(app, 6000);
  seen.push(await row());
  down = true;
  await restart(app, 6000);
  seen.push(await row());
  down = false;
  list = [];
  await restart(app, 6000);
  seen.push(await row());
  down = true;
  await restart(app, 3000);
  seen.push(await row());
  check("a list's row: shown, kept while the service is down, gone once emptied, and not back", seen.join() === "true,true,false,false", seen.join(", "));
  await app.close();
});

await part("first-video", async () => {
  // The very first start may be a double click on a video file: the video comes
  // first and the setup waits until it is closed.
  const net = fakeNetwork();
  const app = await open({
    route: net.route,
    storage: { "harbor.onboarding": "{}" },
    invoke: { mpv_probe: { available: true, binary: "libmpv", version: "0.40", error: null }, harbor_take_pending_file: "C:\\Films\\film.mkv" },
  });
  const setup = app.page.getByRole("button", { name: "تخطّي الإعداد" });
  await app.page.waitForFunction(() => window.__uiCalls.some((c) => c.cmd === "mpv_start"), null, { timeout: 20_000 });
  await app.page.waitForTimeout(6000); // the setup's own first picture is over by then
  check("a video opened on the first start is not covered by the setup", !(await setup.isVisible()));
  await app.page.evaluate(() => window.harbor.navigate("home"));
  await setup.waitFor({ timeout: 15_000 }).catch(() => {});
  check("the setup follows once the video is closed", await setup.isVisible());
  await app.close();
});

process.exit(failed ? 1 : 0);
