// The rows of the home page.
//   rows      posters are as wide as they should be, no line is left half empty,
//             every row has an Arabic name, the Top 10 numbers never move
//   words     Continue Watching: white letters are readable on 50 pictures, on the
//             brightest of them too; one Arabic name and no logo
//   pictures  nobody touches the mouse: at every stop on the way down no picture on
//             screen is missing. "slow" is the same where every picture takes a
//             second and one in eight fails the first time
//   wheel     the whole page is rolled past with the wheel: it moves in every frame,
//             never backwards, and nothing keeps the page busy
//
//   pnpm build && node tests/ui/home-rows.mjs [part]   (SHOTS=dir keeps pictures)
import { open } from "./harness.mjs";
import { fakeNetwork, picture, png } from "./fake-network.mjs";
import { decode } from "./pixels.mjs";

let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}
const only = process.argv[2];
const part = (name, run) => (!only || only === name ? run() : undefined);
const ARABIC = /[؀-ۿ]/;
const json = (data) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });

/** Rows of an add-on: [name, type, how many titles]. The first two pages say the same. */
const CATALOGS = [
  ["Featured", "movie", 20],
  ["RT: Fresh TV Shows", "series", 20],
  ["Marathons & Sagas", "movie", 6],
  ["Shahid VIP", "series", 20],
  ["Weird Westerns", "movie", 3],
  ["Trending Movies", "movie", 20],
  ["Watched By Friends", "movie", 2],
];
const TRANSLATED = { "Shahid VIP": "شاهد VIP", "Weird Westerns": "أفلام غرب غريبة", "Watched By Friends": "شاهدها الأصدقاء" };

/** Fifty pictures that make text hard to read: white, glaring, striped, noisy. */
function hard(n) {
  const kinds = [
    () => [255, 255, 255],
    (x) => (Math.floor(x * 40) % 2 ? [255, 255, 255] : [0, 0, 0]),
    (x, y) => (Math.floor(y * 30) % 2 ? [255, 255, 255] : [250, 230, 40]),
    (x, y) => [255, Math.round(255 * (1 - x * 0.2)), Math.round(255 * y)],
    (x, y) => (((x * 1000) ^ (y * 777)) % 3 ? [255, 255, 255] : [200, 200, 200]),
    (x, y) => [(n * 5) % 256, 255, Math.round(255 * x)],
    (x, y) => [Math.round(180 + 75 * y), Math.round(190 + 65 * x), 255],
    (x, y) => [n * 5, n * 5, n * 5],
  ];
  return png(320, 180, kinds[n % kinds.length]);
}

function network({ titles = 6 } = {}) {
  const net = fakeNetwork();
  net.extra = (address, req) => {
    const url = new URL(address);
    if (url.hostname === "translate.googleapis.com") {
      const lines = url.searchParams.get("q").split("\n");
      return json([lines.map((line, i) => [`${TRANSLATED[line] ?? (/^Library/.test(line) ? `عمل محفوظ رقم ${line.slice(8)}` : "نص مترجم")}${i < lines.length - 1 ? "\n" : ""}`, line])]);
    }
    const lib = url.pathname.match(/hard-(\d+)/);
    if (lib) return { status: 200, contentType: "image/png", body: hard(Number(lib[1])) };
    // The classics are looked up one by one: two of them are found.
    if (url.pathname === "/3/search/movie") {
      const n = ["Cairo Station", "The Land"].indexOf(url.searchParams.get("query")) + 1;
      return json({ results: n ? [{ id: 9100 + n, title: `كلاسيكي ${n}`, original_title: "x", poster_path: `/poster-${n}.jpg`, backdrop_path: `/backdrop-${n}.jpg`, release_date: "1960-01-01", vote_average: 7 }] : [] });
    }
    if (url.hostname === "rows.test") {
      const list = url.pathname.match(/\/catalog\/\w+\/c(\d+)/);
      if (!list) return null;
      const [name, type, count] = CATALOGS[list[1]];
      const metas = Array.from({ length: count }, (_, i) => ({ id: `tt9${list[1]}00${String(i).padStart(2, "0")}`, type, name: `${name.split(" ")[0]} ${i}`, poster: `https://pics.test/poster/${list[1]}${i + 10}.png` }));
      return json({ metas: url.pathname.includes("skip=") ? [] : metas });
    }
    if (url.hostname === "api.strem.io") {
      if (url.pathname.endsWith("addonCollectionGet"))
        return json({
          result: {
            addons: [
              {
                transportUrl: "https://rows.test/manifest.json",
                manifest: { id: "test.rows", name: "Rows", version: "1.0.0", types: ["movie", "series"], resources: ["catalog"], catalogs: CATALOGS.map(([name, type], i) => ({ id: `c${i}`, type, name, extra: [{ name: "skip" }] })) },
              },
            ],
          },
        });
      if (titles > 6 && url.pathname.includes("datastore")) {
        const at = (i) => new Date(Date.now() - (i + 1) * 3_600_000).toISOString();
        const all = Array.from({ length: titles }, (_, i) => ({ _id: `tt70000${String(i).padStart(2, "0")}`, type: i % 2 ? "series" : "movie", name: `Library ${i}`, poster: `https://pics.test/hard-${i}.png`, background: `https://pics.test/hard-${i}.png`, state: { timeOffset: 1_800_000, duration: 6_000_000, video_id: i % 2 ? `tt70000${String(i).padStart(2, "0")}:1:3` : "", season: i % 2, episode: i % 2 ? 3 : 0, lastWatched: at(i) }, removed: false, temp: false, _ctime: at(i), _mtime: at(i) }));
        if (url.pathname.endsWith("Meta")) return json({ result: all.map((i) => [i._id, i._mtime]) });
        const ids = JSON.parse(req.body ?? "{}").ids;
        return json({ result: ids ? all.filter((i) => ids.includes(i._id)) : all });
      }
    }
    const meta = url.pathname.match(/\/meta\/\w+\/tt70000(\d\d)\.json$/);
    if (meta) return json({ meta: { id: `tt70000${meta[1]}`, type: "movie", name: `Library ${Number(meta[1])}`, background: `https://pics.test/hard-${Number(meta[1])}.png`, logo: "https://pics.test/logo/1.png", videos: [] } });
    return null;
  };
  return net;
}

const start = async (net, o = {}) => {
  const app = await open({ width: 1920, height: 1080, route: net.route, settings: { tmdbKey: "test" }, storage: net.signedIn, steady: true, ...o });
  await app.page.waitForSelector('[data-scroll-anchor^="row:"] .harbor-poster', { timeout: 20_000 });
  return app;
};

await part("rows", async () => {
  const net = network();
  const app = await start(net, { height: 9000 });
  await app.page.waitForTimeout(6000);
  if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/rows.png` });
  const seen = await app.page.evaluate(() => {
    const page = document.querySelector('[data-scroll-anchor="cw"]').getBoundingClientRect();
    const rows = [...document.querySelectorAll('[data-scroll-anchor^="row:"], [data-scroll-anchor="top10"], [data-scroll-anchor="cw"]')].map((el) => {
      const cards = [...el.querySelectorAll(".harbor-row-track > *")].map((c) => c.getBoundingClientRect()).filter((r) => r.left > page.left - 5 && r.right < page.right + 5);
      const inside = el.getBoundingClientRect();
      const mine = cards.filter((r) => r.left > inside.left - 2 && r.right < inside.right + 2);
      const posters = [...el.querySelectorAll(".harbor-poster, .harbor-rank-poster")];
      return { key: el.dataset.scrollAnchor, title: el.querySelector("h3")?.textContent.replaceAll("ـ", "").trim() ?? "", top: Math.round(inside.top), shown: mine.length, wide: mine[0]?.width ?? 0, poster: posters[0]?.getBoundingClientRect().width ?? 0, folders: !!el.querySelector(".harbor-tile") };
    });
    return { page: page.width, rows };
  });
  const posterRows = seen.rows.filter((r) => r.key.startsWith("row:") && !r.folders);
  // Before the change: eight posters of 207 px between these margins.
  const wide = posterRows.map((r) => r.wide);
  check("posters at 1920 are nine tenths of what they were", wide.every((w) => Math.abs(w - 207.1 * 0.9) < 1), [...new Set(wide.map((w) => w.toFixed(1)))].join(" "));
  check("Top 10 posters too", Math.abs(seen.rows.find((r) => r.key === "top10").poster - 344 * 0.6 * 0.9) < 3, `${seen.rows.find((r) => r.key === "top10").poster}`);
  const lines = Object.values(Object.groupBy(posterRows, (r) => r.top));
  const empty = lines.filter((l) => l.reduce((n, r) => n + r.shown, 0) < 7);
  check("no line of posters is left half empty", empty.length === 0, empty.map((l) => l.map((r) => `${r.title} ${r.shown}`).join(" + ")).join(" | ") || `${lines.length} lines, ${lines.filter((l) => l.length > 1).length} shared`);
  // A row of an add-on with under four titles that are nowhere else is left out.
  check("rows with few titles share a line", ["ماراثونات", "كلاسيكيات"].every((w) => lines.some((l) => l.length > 1 && l.some((r) => r.title.includes(w)))));
  const foreign = seen.rows.filter((r) => !ARABIC.test(r.title));
  check("every row has an Arabic name", foreign.length === 0, foreign.map((r) => `${r.key}: ${r.title}`).join(" | ") || posterRows.map((r) => r.title).join("، "));

  const number = app.page.locator('[data-scroll-anchor="top10"] [data-rank-number]').first();
  const looks = () => number.evaluate((el) => {
    const s = getComputedStyle(el);
    return `${s.transform} ${s.opacity} ${s.color} ${s.webkitTextStroke} ${el.getBoundingClientRect().top} ${el.parentElement.querySelectorAll("[data-rank-number]").length}`;
  });
  const calm = await looks();
  await app.page.locator('[data-scroll-anchor="top10"] .harbor-rank-poster').first().hover();
  await app.page.waitForTimeout(400);
  check("a Top 10 number stands still under the mouse", (await looks()) === calm, calm);
  const lifted = await app.page.locator('[data-scroll-anchor="top10"] .harbor-rank-poster').first().evaluate((el) => new DOMMatrix(getComputedStyle(el).transform));
  check("its poster still comes forward", lifted.a > 1.04 && lifted.f < -5, `${lifted.a} ${lifted.f}`);
  await app.close();
});

await part("words", async () => {
  // some of them count as the same title (seasons of one show)
  const net = network({ titles: 60 });
  const app = await start(net);
  const cards = app.page.locator('[data-scroll-anchor="cw"] [data-card-text]');
  await app.page.waitForTimeout(3500);
  const light = (rgb) => rgb.map((v) => ((v /= 255), v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const worst = [];
  const texts = [];
  let foreign = 0;
  for (let i = 0; i < 40 && worst.length < 50; i++) {
    // a card is made when its place comes near
    if (!(await cards.nth(worst.length).waitFor({ timeout: 4000 }).then(() => true, () => false))) break;
    const card = cards.nth(worst.length);
    await card.evaluate((el) => el.scrollIntoView({ block: "nearest", inline: "start" }));
    await app.page.waitForTimeout(450);
    // every card that is on screen now, in one picture without the words
    const boxes = await cards.evaluateAll((els) =>
      els.map((el) => {
        const lines = [...el.querySelectorAll(".fit-text > span, svg")].map((s) => s.getBoundingClientRect());
        const r = { left: Math.min(...lines.map((l) => l.left)), top: Math.min(...lines.map((l) => l.top)), right: Math.max(...lines.map((l) => l.right)), bottom: Math.max(...lines.map((l) => l.bottom)) };
        const img = el.parentElement.querySelector("img");
        return { ...r, text: el.innerText, colors: [...el.querySelectorAll(".fit-text")].map((t) => getComputedStyle(t).color), images: el.parentElement.querySelectorAll("img").length, drawn: !!img?.complete && img.naturalWidth > 0, on: r.left > 0 && r.right < innerWidth };
      }),
    );
    await app.page.addStyleTag({ content: "[data-card-text] * { visibility: hidden !important }" }).then((s) => s.evaluate((el) => (window.__hide = el)));
    const shot = decode(await app.page.screenshot());
    await app.page.evaluate(() => window.__hide.remove());
    for (let k = worst.length; k < boxes.length && boxes[k].on && worst.length < 50; k++) {
      const b = boxes[k];
      let top = 0;
      for (let y = Math.floor(b.top); y < b.bottom; y += 2) for (let x = Math.floor(b.left); x < b.right; x += 2) top = Math.max(top, light(shot.at(x, y)));
      worst.push(1.05 / (top + 0.05));
      if (!b.drawn || b.images !== 1 || b.colors.some((c) => c !== "rgb(255, 255, 255)")) foreign++;
      texts.push(b.text.replaceAll("ـ", ""));
    }
  }
  if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/words.png` });
  check("50 pictures were looked at", worst.length === 50, `${worst.length}`);
  check("white letters stand out at least 4.5 to 1 on all of them", Math.min(...worst) >= 4.5, `least ${Math.min(...worst).toFixed(2)}`);
  check("each has its picture, white letters and nothing else over it", foreign === 0, `${foreign}`);
  check("each has one name, in Arabic", texts.every((t) => /محفوظ/.test(t) && !/Library/.test(t)), texts.slice(0, 2).join(" / ").replaceAll("\n", " "));
  await app.close();
});

/** Pictures that should be on screen and are not. */
const missing = (page) =>
  page.evaluate(() => {
    const out = [];
    let seen = 0;
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      return r.width > 40 && r.bottom > 80 && r.top < innerHeight - 4 && r.right > 4 && r.left < innerWidth - 4 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    const drawn = (i) => {
      if (!i.complete || i.naturalWidth <= 1) return false;
      for (let n = i; n && n !== document.body; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.95) return false;
      return true;
    };
    for (const card of document.querySelectorAll(".harbor-row-track > *")) {
      if (!visible(card)) continue;
      seen++;
      if (![...card.querySelectorAll("img")].some((i) => drawn(i) && i.getBoundingClientRect().width > card.getBoundingClientRect().width * 0.4)) out.push(`${card.closest("[data-scroll-anchor]")?.dataset.scrollAnchor}: ${(card.innerText || card.querySelector("[aria-label]")?.ariaLabel || "?").slice(0, 30)}`);
    }
    return { seen, out };
  });

for (const slow of [false, true])
  await part(slow ? "slow" : "pictures", async () => {
    const net = network();
    const tried = new Map();
    if (slow) {
      net.delay = (u) => (/\.(png|jpg|webp)/.test(u) ? 1000 : 150);
      net.fail = (u) => {
        if (!/\.(png|jpg|webp)/.test(u)) return false;
        const n = (tried.get(u) ?? 0) + 1;
        tried.set(u, n);
        return n === 1 && [...u].reduce((sum, c) => sum + c.charCodeAt(0), 0) % 8 === 0;
      };
    }
    // The covers of the folders are not on this machine: any picture will do for them.
    const extra = net.extra;
    net.extra = (u, r) => extra(u, r) ?? (/\.(png|jpe?g|webp|gif)(\?|#|$)|metahub\.space\/background\//.test(u) && !/tmdb\.org|pics\.test/.test(u) ? { status: 200, contentType: "image/png", body: picture(u.length * 7) } : null);
    const app = await start(net);
    await app.page.waitForTimeout(2500);
    const stops = [];
    for (let i = 0; i < 40; i++) {
      const more = await app.page.locator("main").first().evaluate(async (m) => {
        const to = Math.min(m.scrollTop + innerHeight * 0.8, m.scrollHeight - m.clientHeight);
        const step = (to - m.scrollTop) / 30;
        for (let k = 0; k < 30; k++) {
          m.scrollTop += step;
          await new Promise(requestAnimationFrame);
        }
        m.scrollTop = to;
        return m.scrollTop < m.scrollHeight - m.clientHeight - 2;
      });
      // A slow reader stops here; four seconds are allowed at the very end only.
      await app.page.waitForTimeout(more ? (slow ? 1600 : 500) : 4000);
      stops.push({ more, ...(await missing(app.page)) });
      if (!more) break;
    }
    if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/${slow ? "slow" : "pictures"}.png` });
    const bad = stops.flatMap((s) => s.out);
    check(`${slow ? "slow network" : "home"}: no picture is missing at any stop, without a mouse`, bad.length === 0 && !stops.at(-1).more, `${stops.length} stops, ${stops.reduce((n, s) => n + s.seen, 0)} cards${bad.length ? `, missing: ${bad.slice(0, 6).join(" | ")}` : ""}`);
    await app.close();
  });

await part("wheel", async () => {
  const net = network();
  const app = await start(net);
  await app.page.waitForTimeout(5000);
  await app.page.mouse.move(960, 600);
  const cdp = await app.context.newCDPSession(app.page);
  const tasks = [];
  cdp.on("Tracing.dataCollected", ({ value }) => tasks.push(...value));
  await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "toplevel", "blink.user_timing"] } });
  await app.page.evaluate(() => {
    const m = document.querySelector("main");
    const rec = (window.__rec = []);
    const tick = (t) => {
      rec.push([t, m.scrollTop]);
      if (rec.length < 20_000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  for (let i = 0; i < 70; i++) {
    await app.page.mouse.wheel(0, 100);
    await app.page.waitForTimeout(110);
  }
  await app.page.waitForTimeout(900);
  const done = new Promise((ok) => cdp.once("Tracing.tracingComplete", ok));
  await cdp.send("Tracing.end");
  await done;
  const rec = await app.page.evaluate(() => window.__rec);
  const moves = rec.slice(1).map(([, y], i) => y - rec[i][1]);
  const [first, last] = [moves.findIndex((d) => d), moves.findLastIndex((d) => d)];
  const between = moves.slice(first, last + 1);
  check("the page follows the wheel all the way", rec.at(-1)[1] > 6500, `${Math.round(rec.at(-1)[1])} px`);
  check("it never goes back", between.every((d) => d >= -0.5));
  check("it moves in every frame until it rests", between.filter((d) => d === 0).length < between.length * 0.02, `${between.filter((d) => d === 0).length} of ${between.length} stood still`);
  const main = tasks.find((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain" && tasks.some((t) => t.tid === e.tid && t.pid === e.pid && t.name === "FunctionCall"));
  const run = tasks.filter((e) => e.name === "RunTask" && e.tid === main?.tid && e.pid === main?.pid && e.dur).map((e) => ({ ms: (e.tdur ?? e.dur) / 1000, wall: e.dur / 1000, ts: e.ts }));
  const long = run.filter((t) => t.ms > 16).sort((a, b) => b.ms - a.ms);
  if (process.env.WHY)
    for (const t of long.slice(0, 8)) {
      const inside = tasks.filter((e) => e.tid === main.tid && e.pid === main.pid && e.ts >= t.ts && e.ts < t.ts + t.wall * 1000 && e.dur > 1500 && !/RunTask/.test(e.name));
      console.log(`   ${t.ms.toFixed(1)} ms: ${inside.sort((a, b) => b.dur - a.dur).slice(0, 7).map((e) => `${e.name} ${(e.dur / 1000).toFixed(1)}${e.args?.data?.functionName ? ` ${e.args.data.functionName}` : ""}`).join(", ")}`);
    }
  check("nothing keeps the page busy for longer than a frame", run.length > 0 && long.length === 0, `${run.length} tasks, ${long.length} over 16 ms, longest ${Math.max(...run.map((t) => t.ms)).toFixed(1)} ms`);
  await app.close();
});

process.exit(failed ? 1 : 0);
