// Opens every screen of the app at four window sizes and fails on script
// errors, sideways overflow, text cut by its box, text on top of other text,
// and English words that come from the interface.
//
//   pnpm build && node tests/ui/tour.mjs [--shots=<dir>] [--size=1280x800] [--screen=detail]
//
// Titles, stories and pictures come from the small internet in fake-network.mjs.
// no-dots.mjs opens the same screens with long names.
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { leftInEnglish } from "./english.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { tv } from "./fake-tv.mjs";
import { open, serve } from "./harness.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];

export const SIZES = [[960, 600], [1280, 800], [1920, 1080], [2560, 1440]];
const film = { id: "tmdb:movie:1001", type: "movie", name: "فيلم رقم 1", poster: "https://image.tmdb.org/t/p/w342/p1001.png", background: "https://image.tmdb.org/t/p/original/b1001.png", description: "قصة الفيلم رقم 1." };
const show = { ...film, id: "tmdb:tv:2001", type: "series", name: "مسلسل رقم 1", poster: "https://image.tmdb.org/t/p/w342/p2001.png" };
const team = (name) => ({ id: name, name, abbreviation: name.slice(0, 3), score: "1", logo: "", record: "" });
export const SCREENS = {
  home: { kind: "home" }, movies: { kind: "movies" }, shows: { kind: "shows" }, anime: { kind: "anime" }, kids: { kind: "kids" },
  discover: { kind: "discover" }, catalogs: { kind: "catalogs" }, hub: { kind: "hub" }, collections: { kind: "collections" },
  library: { kind: "library" }, queue: { kind: "queue" }, calendar: { kind: "calendar" }, downloads: { kind: "downloads" },
  addons: { kind: "addons" }, live: { kind: "live" }, vod: { kind: "vod" }, settings: { kind: "settings" },
  service: { kind: "service", service: "netflix" },
  detail: { kind: "meta", meta: film }, "detail-series": { kind: "meta", meta: show },
  episode: { kind: "episode-detail", seriesId: show.id, season: 1, episode: 1, seriesMeta: show },
  person: { kind: "person", id: 500 }, collection: { kind: "collection", id: 77 },
  filter: { kind: "filter", filter: { kind: "genre", mediaType: "movie", name: "أكشن", id: 28 } },
  award: { kind: "award", awardType: "oscar" }, "anime-award": { kind: "anime-award", sourceId: "crunchyroll" },
  match: { kind: "match-detail", game: { id: "1", league: "EPL", state: "post", detail: "FT", home: team("الهلال"), away: team("النصر"), startMs: Date.now() } },
  picker: { kind: "picker", meta: film, intent: "play" },
  search: "search",
  player: "player",
  // The same page with a playlist: it needs an app of its own.
  tv: { kind: "live" }, "tv-grid": { kind: "live" }, "tv-guide": { kind: "live" }, "tv-multiview": { kind: "live" },
};
/** Names of products, units and formats stay as they are in Arabic text too, but
 *  not the program's own: in the interface it is هاربور. Names of films, people
 *  and addons are marked in the page. */
const NAMES =
  /^(boost|stremio|torrentio|cinemeta|tmdb|imdb|trakt|simkl|anilist|mal|myanimelist|letterboxd|mdblist|letterboxd|rpdb|omdb|fanart|tvdb|gemini|google|claude|netflix|disney|hulu|prime|video|apple|max|hbo|paramount|peacock|crunchyroll|discord|telegram|github|youtube|vulkan|nvidia|rtx|rife|mpv|ffmpeg|webview|windows|hdr|sdr|dolby|vision|atmos|dts|bluray|remux|web|dl|uhd|fps|hz|mb|gb|kb|ms|ctrl|shift|alt|esc|tab|enter|space|del|url|api|json|m3u|m3u8|epg|iptv|p2p|vpn|socks5|wireguard|dlna|chromecast|airplay|real|debrid|alldebrid|premiumize|torbox|link|pg|tv|ma|nc|ft|mkv|mp4|srt|ass|vtt|opensubtitles|subdl|jikan|kitsu|wikidata|metacritic|rotten|tomatoes|popcornmeter|tomatometer|rt|cam|ts|imax|sync|id|ip|oscar|emmy|bafta|sag|taaf|jmaf|vip|pro|plus|n|x|k|libmpv|hevc|truehd|pin)$/i;
const ADDRESS = /[A-Z]:\\[^()]*|\b[\w-]+(\.[\w-]+)+\b|#[0-9a-f]{6}\b/gi;

export function measure() {
  const found = [];
  const root = document.getElementById("root");
  const say = (kind, el, text) => found.push({ kind, text: String(text).replace(/\s+/g, " ").trim().slice(0, 90), where: `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(/\s+/).slice(0, 6).join(".")}` });
  const wide = document.scrollingElement.scrollWidth - innerWidth;
  if (wide > 1) say("sideways", document.body, `${wide}px`);
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  const hides = (v) => v === "hidden" || v === "clip";
  const scrolls = (v) => v === "auto" || v === "scroll";
  const css = (el) => getComputedStyle(el);
  const clip = (r, b) => ({ left: Math.max(r.left, b.left), right: Math.min(r.right, b.right), top: Math.max(r.top, b.top), bottom: Math.min(r.bottom, b.bottom) });
  const texts = [];
  const size = (s) => parseFloat(s.fontSize);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    const text = n.nodeValue.trim();
    if (!text || el.closest("svg, script, style, option, textarea, .sr-only, [aria-hidden=true], [data-preview], [inert]") || !shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    texts.push({ el, text, r });
    const s = css(el);
    // A story in Latin letters reads from the left, and still stands where all stories stand.
    if (s.direction === "ltr" && s.display !== "inline" && el.parentElement.closest("[dir]")?.dir === "rtl" && s.textAlign !== "center") {
      const b = el.getBoundingClientRect();
      const [before, after] = [b.right - parseFloat(s.paddingRight) - r.right, r.left - b.left - parseFloat(s.paddingLeft)];
      if (el.childNodes.length === 1 && before - after > size(s)) say("left alone", el, text);
    }
    const clamp = s.webkitLineClamp !== "none" || s.textOverflow === "ellipsis";
    let inside = r;
    for (let p = el; p && p !== root; p = p.parentElement) {
      const ps = css(p);
      if (scrolls(ps.overflowX) || scrolls(ps.overflowY) || ps.position === "fixed") break;
      const b = p.getBoundingClientRect();
      // A text that fades out at the edge is a choice; one cut without a sign is a fault.
      if (ps.maskImage !== "none") { inside = clip(inside, b); continue; }
      if (hides(ps.overflowX) && !clamp && ps.textOverflow !== "ellipsis" && Math.max(b.left - inside.left, inside.right - b.right) > 2 && b.width > 4) { say("cut", el, `${text} (${Math.round(Math.max(b.left - inside.left, inside.right - b.right))}px)`); break; }
      if (hides(ps.overflowY) && !clamp && Math.max(b.top - inside.top, inside.bottom - b.bottom) > size(s) * 0.3 && b.height > 4) { say("cut", el, `${text} (height)`); break; }
    }
  }
  const layer = (el) => { for (let p = el; p && p !== document.body; p = p.parentElement) { const s = css(p); if (s.position === "fixed" || s.position === "sticky") return p; if (scrolls(s.overflowY) || scrolls(s.overflowX)) return p; } return document.body; };
  texts.sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < texts.length; i++)
    for (let j = i + 1; j < texts.length && texts[j].r.top < texts[i].r.bottom; j++) {
      const [a, b] = [texts[i], texts[j]];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || layer(a.el) !== layer(b.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 3 && h > Math.min(a.r.height, b.r.height) * 0.45) {
        const seen = document.elementsFromPoint((Math.max(a.r.left, b.r.left) + Math.min(a.r.right, b.r.right)) / 2, (Math.max(a.r.top, b.r.top) + Math.min(a.r.bottom, b.r.bottom)) / 2);
        if (seen.some((e) => e === a.el || a.el.contains(e)) && seen.some((e) => e === b.el || b.el.contains(e))) say("overlap", a.el, `${a.text.slice(0, 40)} × ${b.text.slice(0, 40)}`);
      }
    }
  const words = texts.map(({ el, text }) => ({ el, text })).concat(
    [...document.querySelectorAll("[placeholder], [title], button[aria-label], a[aria-label], [role=dialog][aria-label]")].filter(shown).flatMap((el) => ["placeholder", "title", "aria-label"].map((k) => ({ el, text: el.getAttribute(k) ?? "" }))),
  );
  return { found, words: words.filter((w) => /[A-Za-z]{2,}/.test(w.text) && !w.el.closest("[data-no-translate]")).map((w) => ({ text: w.text.trim().slice(0, 120), where: w.el.tagName.toLowerCase() })) };
}

const TV_BUTTONS = { "tv-grid": "الشبكة", "tv-guide": "الدليل", "tv-multiview": "عدة قنوات" };
const CHANNELS = new RegExp([...tv.channels.map((c) => c.name), "NBA", "NFL"].join("|"), "g");

/** The app with everything SCREENS needs; `playlist` for the ones named tv*. */
export async function openApp({ server, browser, size: [width, height], net, playlist = false, storage = {} }) {
  if (playlist) net.extra = tv.extra;
  const app = await open({
    server, browser, width, height, route: net.route, storage: { ...net.signedIn, ...storage }, settings: { tmdbKey: "test", ...(playlist ? tv.settings : {}) },
    invoke: { mpv_probe: { available: true, binary: "libmpv", version: "0.40", error: null }, mpv_start: () => {
      setTimeout(() => {
        const e = (d) => window.__uiEmit("mpv://event", d);
        e({ event: "file-loaded" });
        for (const [name, data] of Object.entries({ duration: 1440, "time-pos": 300, pause: false, width: 1920, height: 1080, "track-list": [{ type: "video", id: 1, selected: true }, { type: "audio", id: 1, lang: "ara", selected: true, codec: "aac" }] })) e({ event: "property-change", name, data });
      }, 100);
    } },
  });
  await app.page.waitForFunction(() => window.harbor?.navigate);
  return app;
}

/** Opens one of SCREENS and waits for what is on it. Returns what went wrong. */
export async function visit(app, name, frame = SCREENS[name]) {
  const { width, height } = app.page.viewportSize();
  if (frame === "search") await app.page.evaluate(() => window.harbor.search());
  else if (frame === "player") await app.emit("harbor:open-file", "C:\\Films\\فيلم.mkv");
  else if (!(await app.show(frame))) return `no way to open ${name}`;
  if (TV_BUTTONS[name]) await app.page.locator("button", { hasText: TV_BUTTONS[name] }).first().click();
  // An empty screen would pass every check below: wait for its content.
  const drawn = await app.page
    .waitForFunction(() => [...document.querySelectorAll("#root *, [role=dialog] *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 1) && e.getBoundingClientRect().top > 70 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length > 3, null, { timeout: 12_000 })
    .catch(() => null);
  await app.page.waitForTimeout(name === "home" ? 2500 : 900);
  if (frame === "player") await app.page.mouse.move(width / 2, height / 2);
  await app.page.waitForTimeout(250);
  return drawn ? "" : "empty screen";
}

async function main() {
  const shots = arg("shots");
  if (shots) await mkdir(shots, { recursive: true });
  const sizes = arg("size") ? [arg("size").split("x").map(Number)] : SIZES;
  const names = arg("screen") ? arg("screen").split(",") : Object.keys(SCREENS);
  const server = await serve();
  const browser = await chromium.launch();
  const faults = new Map();
  const add = (key, at) => faults.set(key, [...(faults.get(key) ?? []), at]);

  async function tour(size, names, playlist) {
    if (!names.length) return;
    const [width] = size;
    const app = await openApp({ server, browser, size, net: fakeNetwork(), playlist });
    for (const name of names) {
      const at = `${name} ${width}`;
      const before = app.errors.length;
      const wrong = await visit(app, name);
      if (wrong) add(wrong, at);
      if (shots) await app.page.screenshot({ path: join(shots, `${name}-${width}.png`) });
      const { found, words } = await app.page.evaluate(measure);
      // A screen that is done must come to rest: endless rendering heats the PC
      // and keeps screens that load later from ever appearing. Give a screen that
      // is still loading a few seconds.
      const reads = () => app.page.evaluate(async () => {
        const get = Storage.prototype.getItem;
        let n = 0;
        Storage.prototype.getItem = function (k) { n++; return get.call(this, k); };
        await new Promise((r) => setTimeout(r, 400));
        Storage.prototype.getItem = get;
        return n;
      });
      let busy = await reads();
      for (let i = 0; i < 6 && busy > 100; i++) {
        await app.page.waitForTimeout(700);
        busy = await reads();
      }
      if (busy > 100) add(`busy: ${name} never comes to rest`, `${at} (${busy} reads of the storage in 0.4 s)`);
      for (const f of found) add(`${f.kind}: ${f.text}  [${f.where}]`, at);
      for (const text of await leftInEnglish(app.page)) add(`left in english: ${text}`, at);
      for (const w of words) {
        const left = (w.text.replace(ADDRESS, "").replace(CHANNELS, "").match(/[A-Za-z][A-Za-z']+/g) ?? []).filter((x) => !NAMES.test(x));
        if (left.length) add(`english: ${w.text}  [${w.where}]`, at);
      }
      for (const e of app.errors.slice(before)) if (!/Failed to load resource|(IO|Transmuxing)Controller\] > .*404/.test(e)) add(`error: ${e.slice(0, 300)}`, at);
      if (name === "search") await app.page.keyboard.press("Escape");
    }
    await app.context.close();
  }
  for (const playlist of [false, true]) {
    const some = names.filter((n) => n.startsWith("tv") === playlist);
    await Promise.all(sizes.map((size) => tour(size, some, playlist)));
  }
  await browser.close();
  server.stop();
  for (const [what, where] of [...faults].sort()) console.log(`${what}\n      ${[...new Set(where)].join(", ")}`);
  console.log(faults.size ? `${faults.size} faults` : `${names.length} screens × ${sizes.length} sizes: no faults`);
  process.exit(faults.size ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
