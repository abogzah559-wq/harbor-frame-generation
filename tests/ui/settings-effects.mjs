// What each interface setting changes on the screen, or tells Windows.
//
// Every row is a setting, the value it is given, where to look and what is seen
// there with the setting as it comes and then with the new value. The rows of a
// group share one start of the app, so a group holds settings that do not touch
// each other.
//
//   node tests/ui/settings-effects.mjs [only groups or keys whose name contains this]
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fakeNetwork } from "./fake-network.mjs";
import { CURRENT, open, serve } from "./harness.mjs";
import { film, show, STREAMS, titles } from "./titles.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const only = process.argv[2] ?? "";
const groups = [];
/** rows: { key: [value, look, before, after] }; `look` runs in the page. */
const group = (name, scene, rows) => groups.push({ name, ...scene, rows });

/** Runs in the page before each look. */
function eyes() {
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const all = (css, root = document) => [...root.querySelectorAll(css)].filter(seen);
  const text = (e) => (e?.innerText ?? "").replace(/\s+/g, " ").trim();
  window.see = {
    all,
    text,
    has: (css) => all(css).length > 0,
    style: (css, name) => (all(css)[0] ? getComputedStyle(all(css)[0])[name] : null),
    /** The marks on the cards of a row: "IMDb 7.9 91%". */
    card: () => text(all("button:has([data-preview-anchor]) [data-preview-anchor]").find((e) => /\d/.test(text(e)))),
    /** The scores under the title on the page of a film. */
    scores: () => all("[data-facts]").map(text).join(" "),
    says: (words) => text(document.body).includes(words),
  };
}


/** The first row of posters comes into view, which is when their scores are asked for. */
const row = async (page) => {
  await page.locator("button.flex-col [data-preview-anchor]").first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
};
const home = { act: row };
const onPage = (frame) => ({ frame });

group("home", home, {
  showImdbBadge: [false, () => see.has('[data-preview-anchor] svg[aria-label="IMDb"]'), true, false],
  showRtBadge: [false, () => see.has('[data-preview-anchor] svg[aria-label^="Rotten"]'), true, false],
  showCardBadges: [false, () => see.has("[data-preview-anchor] .lucide-refresh-ccw"), true, false],
  hidePosterTitles: [true, () => see.has("[data-scroll-anchor^='row:'] button:has([data-preview-anchor]) > .fit-text"), true, false],
  posterRadius: [4, () => see.style("[data-preview-anchor] .harbor-poster:not(.rounded-xl)", "borderRadius"), "12px", "4px"],
  rowTitleScale: [1.25, () => see.style("h3", "fontSize"), "24px", "30px"],
  heroFull: [false, () => see.has(".harbor-hero-full"), true, false],
  useNativeTitleBar: [true, () => see.has(".harbor-win-control"), true, false],
});
// How a poster comes is for those that come before somebody's eyes: straight to the end of
// the page, where none are ready yet. The rows move on as others arrive, so each is looked
// at in the moment it comes.
const toTheEnd = async (page) => {
  await page.evaluate(() => {
    window.came = new Set();
    new MutationObserver((changes) => {
      for (const added of changes.flatMap((c) => [...c.addedNodes]))
        for (const img of added.parentElement?.querySelectorAll("[data-preview-anchor] img") ?? []) {
          const place = img.getBoundingClientRect();
          if (place.top < innerHeight && place.bottom > 0) for (const name of img.classList) window.came.add(name);
        }
    }).observe(document.body, { childList: true, subtree: true });
    const main = [...document.querySelectorAll("main")].at(-1);
    main.scrollTop = main.scrollHeight;
  });
  await page.waitForTimeout(5000);
};
group("posters that come", { act: toTheEnd, slowly: true }, {
  posterEffect: ["fade", () => [...window.came].filter((c) => /^picture-/.test(c)).join(" "), "", "picture-fade"],
});
// The places of the menu are told apart by the pages they open.
const places = () => see.all("aside button, aside a").map((e) => see.text(e) || e.getAttribute("aria-label")).filter((w) => /^(الرئيسية|اكتشف|أفلام|سينما|مسلسلات|أنمي|البث المباشر|قوائم التشغيل|مكتبتي)$/.test(w)).join(" ");
const menu = { act: (page) => page.locator("button:has(.lucide-menu)").first().click().then(() => page.waitForTimeout(600)) };
const usual = "الرئيسية اكتشف أفلام مسلسلات أنمي البث المباشر مكتبتي";
group("the menu", menu, {
  hideContent: [{ anime: true, liveTv: true, sports: false, adult: true }, places, usual, "الرئيسية اكتشف أفلام مسلسلات مكتبتي"],
});
group("the menu with playlists", menu, {
  showPlaylistsTab: [true, places, usual, "الرئيسية اكتشف أفلام مسلسلات أنمي البث المباشر قوائم التشغيل مكتبتي"],
});
group("the menu in its own order", menu, {
  navCustomization: [{ order: ["shows"], hidden: ["discover"], renamed: { movies: "سينما" } }, places, usual, "مسلسلات الرئيسية سينما أنمي البث المباشر مكتبتي"],
});
group("own code and colours", {}, {
  customCss: ["body{outline-offset:7px}", () => getComputedStyle(document.body).outlineOffset, "0px", "7px"],
  customHtml: ['<i id="mine"></i>', () => !!document.querySelector("#mine"), false, true],
  customJs: ["window.mine = 7", () => window.mine ?? 0, 0, 7],
  theme: [{ preset: "nord" }, () => getComputedStyle(document.documentElement).getPropertyValue("--color-canvas").trim(), "oklch(0.135 0.004 270)", "#2e3440"],
});
group("size of the posters", home, {
  posterScale: [1.25, () => see.style("[data-scroll-anchor^='row:'] .harbor-row-track:has([data-preview-anchor])", "gridAutoColumns"), "176.75px", "239.667px"],
});
group("shade of the banner", home, {
  heroShadow: [40, () => see.has('[style="opacity: 0.4;"]'), false, true],
});
group("marks on the cards", { act: row, with: { cardBadgeLimit: 6, showImdbBadge: false, showRtBadge: false } }, {
  showPopcornBadge: [true, () => see.card().includes("83%"), false, true],
  showMetacriticBadge: [true, () => see.card().split(/[ ·]+/).includes("71"), false, true],
  showLetterboxdBadge: [true, () => see.card().split(/[ ·]+/).includes("3.9"), false, true],
  showMdblistBadge: [true, () => see.card().split(/[ ·]+/).includes("77"), false, true],
  showTraktBadge: [true, () => see.card().includes("82%"), false, true],
});
group("place and number of the marks", {
  act: row, with: { showPopcornBadge: true, showMetacriticBadge: true, showLetterboxdBadge: true, showMdblistBadge: true, showTraktBadge: true },
}, {
  cardBadgeLimit: [6, () => ["7.9", "91%", "83%", "71", "3.9", "77", "82%"].filter((v) => see.card().split(/[ ·]+/).includes(v)).length, 3, 6],
  badgePlacement: ["top", () => see.has("[data-preview-anchor] .top-1\\.5"), false, true],
});
group("a score from TMDB alone", { act: row, with: { showImdbBadge: false } }, {
  showTmdbBadge: [true, () => see.all("[data-preview-anchor] span").some((e) => see.text(e) === "TMDB"), false, true],
});
group("home as in the first version", {}, {
  homeMode: ["classic", () => see.has("[data-scroll-anchor=hero]"), true, false],
});

/** The mouse rests on the third card of a row. */
const hover = async (page) => {
  const card = page.locator("[data-scroll-anchor^='row:'] button:has(> .fit-text) [data-preview-anchor]").nth(2);
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  await card.hover();
  await page.waitForTimeout(1200);
};
group("card under the mouse", { act: hover }, {
  hoverPreviewEnabled: [true, () => see.says("التفاصيل"), false, true],
});
for (const style of ["elegant", "frosted", "cinema", "spotlight"]) {
  group(`card under the mouse: ${style}`, { act: hover, with: { hoverPreviewEnabled: true } }, {
    cardHoverStyle: [style, () => see.says("التفاصيل"), true, false],
  });
}

group("page of a film", onPage({ kind: "meta", meta: film }), {
  showImdbDetail: [false, () => see.scores().includes("7.9"), true, false],
  showTmdbDetail: [false, () => see.scores().includes("TMDB 7.4"), true, false],
  showRtDetail: [false, () => see.scores().includes("91%"), true, false],
  showRtAudienceDetail: [false, () => see.scores().includes("83%"), true, false],
  showLetterboxdDetail: [false, () => see.scores().includes("3.9"), true, false],
  showMetacriticDetail: [false, () => see.scores().includes("71"), true, false],
  showTraktDetail: [false, () => see.scores().includes("82%"), true, false],
  showMdblistDetail: [false, () => see.scores().includes("77"), true, false],
  instantPlay: [false, () => see.has(".animate-nudge-in"), true, false],
});
group("buttons of a film", onPage({ kind: "meta", meta: film }), {
  showWatchedButton: [false, () => see.has('button[aria-label="علّم كمُشاهد"]'), true, false],
});
// 960 pixels, the narrowest window, at the interface size of 135 %
group("menu of a film where its buttons do not fit", { ...onPage({ kind: "meta", meta: film }), width: 710, act: (page) => page.locator('button[aria-label="إجراءات أخرى"]:visible').click() }, {
  showWatchedButton: [false, () => see.says("علّم كمُشاهد"), true, false],
});
group("comments", { ...onPage({ kind: "meta", meta: film }), act: (page) => page.mouse.move(800, 500).then(() => page.mouse.wheel(0, 20_000)).then(() => page.waitForTimeout(1500)) }, {
  showTraktComments: [true, () => [...document.querySelectorAll("h2, h3")].some((e) => see.text(e) === "تعليقات Trakt"), false, true],
});
group("scores of a film", onPage({ kind: "meta", meta: film }), {
  showDetailRatings: [false, () => /7\.9|91%|3\.9/.test(see.scores()), true, false],
});

const series = onPage({ kind: "meta", meta: show });
const episodes = () => see.all("[data-episodes] *").filter((e) => !e.children.length && /^الحلقة \d+$/.test(see.text(e))).map((e) => Number(see.text(e).slice(7)));
const first10 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
group("episodes of a series", series, {
  episodeSort: ["newest", episodes, first10, [...first10].reverse()],
  showEpisodeRating: [false, () => see.text(see.all("[data-episodes]")[0]).includes("8.8"), true, false],
  showEpisodeDescription: [false, () => see.text(see.all("[data-episodes]")[0]).includes("تتصاعد الأحداث"), true, false],
  hdEpisodeImages: [false, (asked) => asked.filter((u) => /\/w300\/b900\d/.test(u)).length > 0, false, true],
});
for (const [layout, name] of [["strip", "عرض أفقي"], ["grid", "عرض شبكي"]]) {
  group(`episodes as ${layout}`, series, {
    episodeLayout: [layout, new Function(`return see.has('[data-episodes] button.bg-ink[aria-label="${name}"]')`), false, true],
  });
  group(`newest first as ${layout}`, { ...series, with: { episodeLayout: layout } }, {
    episodeSort: ["newest", () => see.all("[data-episodes] *").map((e) => (e.children.length ? null : see.text(e).match(/^الحلقة (\d+)$/)?.[1])).find(Boolean), "1", "10"],
  });
}
const hidden = { ...series, with: { hideSpoilers: true, spoilerSkipNext: false } };
group("spoilers", series, {
  hideSpoilers: [true, () => see.has('[data-episodes] [class*="blur-[14px]"]') && see.has('[data-episodes] [class*="blur-[5px]"]'), false, true],
});
group("what a spoiler is", hidden, {
  spoilerHideThumbnails: [false, () => see.has('[data-episodes] [class*="blur-[14px]"]'), true, false],
  spoilerHideTitles: [false, () => see.all('[data-episodes] [class*="blur-[5px]"]').some((e) => /^الحلقة/.test(see.text(e))), true, false],
  spoilerHideDescriptions: [false, () => see.all('[data-episodes] [class*="blur-[5px]"]').some((e) => /^تتصاعد/.test(see.text(e))), true, false],
});
group("the episode that is next", hidden, {
  spoilerSkipNext: [true, () => see.all('[data-episodes] [class*="blur-[5px]"]').some((e) => /^الحلقة 1$/.test(see.text(e))), true, false],
});
group("page of an episode", { ...onPage({ kind: "episode-detail", seriesId: show.id, season: 1, episode: 1, seriesMeta: show }), with: { hideSpoilers: true } }, {
  blurEpisodes: [true, () => see.has('img[class*="blur-[48px]"]'), false, true],
});

const picker = { frame: { kind: "picker", meta: film, intent: "play" }, wait: 3000 };
group("list of sources", picker, {
  showQualityBadge: [false, () => see.has('img[src*="4k_uhd"]'), true, false],
  streamBackdropBlur: [false, () => see.has(".-z-10 canvas"), true, false],
  fullStreamDescription: [false, () => see.has("[data-source] [data-file].truncate"), false, true],
});
group("list of sources in short", picker, {
  pickerLayout: ["condensed", () => see.has("[data-source]"), true, false],
});

group("names of the sources", { ...picker, with: { pickerLayout: "condensed" } }, {
  pickerShowFilename: [true, () => see.says("Movie.1.2024.2160p.WEB-DL.DV.HDR.TrueHD.Atmos.7.1.x265-GRP"), false, true],
});
const sources = () => see.all("[data-source] [data-file]").map((e) => see.text(e).match(/^\S*Movie\S*/)?.[0].match(/2160p|FRENCH|BluRay|WEBRip|720p|HDCAM/)?.[0]).filter(Boolean).join(" ");
const more = {
  ...picker,
  answer: (url) => (/torrentio\.strem\.fun\/.*stream\//.test(url) ? { status: 200, contentType: "application/json", body: JSON.stringify({ streams: [
    ...STREAMS,
    { name: "Torrentio\n1080p", title: "Movie.1.2024.1080p.FRENCH.WEB.x264-GRP\n👤 60 💾 4 GB ⚙️ YGG\n🇫🇷", infoHash: "6".repeat(40), fileIdx: 0 },
  ] }) } : null),
};
group("order of the sources", more, { streamSort: ["harbor", sources, "2160p BluRay WEBRip 720p HDCAM FRENCH", "2160p BluRay 720p FRENCH WEBRip HDCAM"] });
group("sources in my languages", { ...more, with: { preferredLanguages: ["Arabic"] } }, { requirePreferredLanguage: [true, sources, "2160p BluRay WEBRip 720p HDCAM FRENCH", "2160p BluRay WEBRip 720p HDCAM"] });
group("languages of the sources", { ...more, with: { streamSort: "harbor" } }, { preferredLanguages: [["Arabic"], sources, "2160p BluRay 720p FRENCH WEBRip HDCAM", "2160p WEBRip BluRay 720p FRENCH HDCAM"] });
group("own filter of the sources", picker, {
  customStreamFilters: [[{ id: "f1", name: "مرشّحي", resolution: ["720p"] }], () => see.says("مرشّحي"), false, true],
});

const calendar = onPage({ kind: "calendar" });
const days = () => see.all(".grid-cols-7 > div").map(see.text).find((t) => /^[ء-ي]+$/.test(t));
group("calendar", { ...calendar, with: { calendarSource: "all" } }, {
  weekStartsMonday: [true, days, "الأحد", "الاثنين"],
});
const chosen = () => see.text(see.all('button[aria-pressed="true"]').find((e) => e.title));
for (const [source, name] of [["all", "كل القادم"], ["anticipated", "المنتظر على Trakt"], ["custom", "مخصص"]]) {
  group(`calendar of ${source}`, calendar, { calendarSource: [source, chosen, "مكتبتي", name] });
}

const saved = ["الممر", "Batman", "كيرة والجن", "Alien"].map((name, i) => ({
  _id: `tt810000${i}`, type: "movie", name, poster: `https://pics.test/poster/${920 + i}.png`, removed: false, temp: i === 3,
  state: { timeOffset: 0 }, _mtime: new Date(Date.now() - (i + 1) * 3_600_000).toISOString(),
}));
const library = {
  ...onPage({ kind: "library" }),
  answer: (url) => (url.includes("api.strem.io") && url.endsWith("datastoreGet") ? { status: 200, contentType: "application/json", body: JSON.stringify({ result: saved }) } : null),
};
const shelf = () => see.all("button, a, p, span, h3").filter((e) => !e.children.length).map(see.text).filter((t) => ["الممر", "Batman", "كيرة والجن", "Alien"].includes(t)).join(" ");
group("library", library, {
  libraryBookmarkedOnly: [false, () => see.says("Alien"), false, true],
});
group("order of the library", library, {
  librarySort: ["title", shelf, "الممر Batman كيرة والجن", "الممر كيرة والجن Batman"],
});

const prefs = (name) => (calls) => calls.findLast((c) => c.cmd === "tray_set_prefs").args.prefs[name];
const engine = (name) => (calls) => calls.findLast((c) => c.cmd === "torrent_engine_set_options").args[name];
group("what Windows is told", { told: true }, {
  closeToTray: [true, prefs("closeToTray"), false, true],
  trayAlwaysOnTop: [true, prefs("alwaysOnTop"), false, true],
  pauseMinimized: [false, prefs("pauseMinimized"), true, false],
  pauseUnfocused: [true, prefs("pauseUnfocused"), false, true],
  uiScale: [1.25, (calls) => calls.findLast((c) => c.cmd === "plugin:webview|set_webview_zoom").args.value, 1, 1.25],
  discordRichPresence: [false, (calls) => calls.findLast((c) => c.cmd === "discord_set_enabled").args.on, true, false],
  stremioDeeplinkInstall: [false, (calls) => calls.findLast((c) => c.cmd === "deeplink_set_stremio").args.enabled, true, false],
  streamCacheMaxGb: [20, engine("maxGb"), 0, 20],
  streamCacheRetentionHours: [72, engine("retentionHours"), 24, 72],
  streamCacheDir: ["D:\\Cache", engine("dir"), null, "D:\\Cache"],
  serveWebUi: [true, (calls) => calls.some((c) => c.cmd === "web_serve_start"), false, true],
});

const server = await serve();
const browser = await chromium.launch();

async function look(g, settings, rows) {
  const net = fakeNetwork();
  net.extra = (url, req) => g.answer?.(url, req) ?? titles(url, req);
  if (g.slowly) net.delay = (url) => (/\.(png|jpg|webp)\b/.test(url) ? 500 : 0);
  const app = await open({
    server, browser, width: g.width ?? 1600, height: 1000, steady: true, route: net.route, storage: net.signedIn,
    settings: { ...CURRENT, tmdbKey: "test", omdbKey: "test", mdblistKey: "test", ...g.with, ...settings },
  });
  try {
    await app.page.waitForFunction(() => window.harbor?.navigate);
    await app.page.waitForTimeout(2500);
    if (g.frame) {
      assert.ok(await app.show(g.frame));
      await app.page.waitForTimeout(g.wait ?? 2200);
    }
    await app.page.evaluate(eyes);
    await g.act?.(app.page);
    const found = {};
    for (const [key, [, see]] of rows) found[key] = g.told ? see(await app.calls()) : await app.page.evaluate(see, net.requests);
    if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/${g.name.replace(/\W+/g, "-")}-${Object.keys(settings).length ? "after" : "before"}.png` });
    return found;
  } finally {
    await app.close();
  }
}

let passed = 0;
let failed = 0;
const queue = groups.filter((g) => g.name.includes(only) || Object.keys(g.rows).some((k) => k.includes(only)));
await Promise.all([0, 1, 2].map(async () => {
  for (let g = queue.shift(); g; g = queue.shift()) {
    const rows = Object.entries(g.rows);
    const say = (key, words) => { failed++; console.log(`FAIL ${g.name}: ${key}\n     ${words}`); };
    try {
      const before = await look(g, {}, rows);
      const after = await look(g, Object.fromEntries(rows.map(([k, [v]]) => [k, v])), rows);
      for (const [key, [value, , was, is]] of rows) {
        try {
          assert.deepEqual(before[key], was, "as it comes");
          assert.deepEqual(after[key], is, `with ${JSON.stringify(value)}`);
          passed++;
        } catch (e) {
          say(key, `${e.message.split("\n")[0]}: before ${JSON.stringify(before[key])}, after ${JSON.stringify(after[key])}`);
        }
      }
    } catch (e) {
      say("the whole group", e.message);
    }
  }
}));
console.log(`\n${passed} settings change what they say, ${failed} do not`);
await browser.close();
server.stop();
process.exit(failed ? 1 : 0);
