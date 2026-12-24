// Opens every screen of the app with very long Arabic and English names, scrolls
// through it, and fails when a text ends in dots, is cut without fading out or
// has lost its beginning.
//
//   pnpm build && node tests/ui/no-dots.mjs [--shots=<dir>] [--size=1280x800] [--screen=detail]
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { ARABIC } from "./english.mjs";
import { fakeNetwork, longNames } from "./fake-network.mjs";
import { serve } from "./harness.mjs";
import { SCREENS, measure, openApp, visit } from "./tour.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];

const SIZES = [[1280, 800], [1920, 1080]];
/** Enough of the long lists: below it, they are the same cards again. */
const DEEP = 6;
/** Screens within a screen: what to press for them once it is open. */
const press = (role, name) => (page) => page.getByRole(role, { name, exact: true }).first().click({ timeout: 5000 });
const PARTS = {
  calendar: { all: press("button", ARABIC["All upcoming"]) },
  library: { history: press("button", ARABIC["library.history"]), local: press("button", ARABIC.Local), lists: press("button", ARABIC["My Lists"]), mal: press("button", "MAL") },
  search: { results: (page) => page.locator("input:visible").last().fill("رقم") },
};

// Someone who has used the app for a while: saved, listed and downloaded titles.
const poster = (n) => `https://pics.test/poster/${n}.png`;
const several = (make) => Array.from({ length: 9 }, (_, i) => make(i + 1));
const at = Date.now();
const LISTED = longNames(several((n) => ({ id: `tmdb:movie:${1000 + n}`, type: "movie", name: `فيلم رقم ${n}`, poster: poster(n), addedAt: at })));
const KEPT = {
  "harbor.watchlist.v1": LISTED,
  "harbor.customlists.v1": several((n) => ({ id: `l${n}`, name: longNames({ name: `قائمة ${n}` }).name, createdAt: at, updatedAt: at, items: LISTED })),
  "harbor.downloads.v1": longNames(several((n) => ({ id: `d${n}`, metaId: `tt${n % 5}`, title: `مسلسل ${n % 5}`, subtitle: `الحلقة ${n}`, poster: poster(n), season: 1, episode: n, streamLabel: null, url: "", path: `D:\\Films\\${n}.mkv`, status: "done", receivedBytes: 9e8, totalBytes: 9e8, ratio: 1, bytesPerSec: 0, error: null, startedAt: at - n }))),
  "harbor.library.local.v1": longNames(several((n) => ({ id: `f${n}`, path: `D:\\Films\\${n}.mkv`, filename: `${n}.mkv`, title: `ملف ${n}`, year: 2024, type: n % 3 ? "movie" : "show", season: n % 3 ? null : 1, episode: n % 3 ? null : 1, poster: poster(n), addedAt: at }))),
  "harbor.mal.session.v1.p1": { accessToken: "x", refreshToken: "x", createdAt: at, expiresAt: at * 2, userName: "viewer" },
  "harbor.mal.list.v1": [{ status: "watching", entries: longNames(several((n) => ({ status: "watching", score: 8, numEpisodesWatched: n, isRewatching: false, updatedAt: new Date(at).toISOString(), anime: { id: 4000 + n, title: `أنمي ${n}`, mainPicture: poster(n), numEpisodes: 12, mean: 8, mediaType: "tv" } }))) }],
};
const storage = Object.fromEntries(Object.entries(KEPT).map(([k, v]) => [k, JSON.stringify(v)]));
const child = { "harbor.profiles.v1": JSON.stringify({ profiles: [{ id: "p1", name: "طفل", color: "#c33", kid: true }], activeId: "p1" }) };

// An addon with rows of its own.
const reply = (data) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
const ROWS = several((n) => ({ id: `row${n}`, type: "movie", name: `صف ${n}` }));
const manifest = { id: "rows.test", name: "إضافة 3", version: "1.0.0", description: "", types: ["movie"], resources: ["catalog"], catalogs: ROWS };
function installed(address) {
  if (address.includes("addonCollectionGet")) return reply({ result: { addons: [{ transportUrl: "https://rows.test/manifest.json", manifest, flags: {} }] } });
  if (!address.startsWith("https://rows.test/")) return null;
  return reply(address.endsWith("manifest.json") ? manifest : { metas: LISTED.map((m) => ({ ...m, name: "فيلم 5" })) });
}

/** Texts of the interface that end in dots by themselves: "loading…". */
const OWN = Object.values(ARABIC).filter((v) => /(…|\.\.\.)$/.test(v)).map((v) => v.split(/\{\w+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*"));

/** Runs in the page: dots in what is on screen now, and names that fade out at
 *  their beginning, as English ones do in a line written from the right. */
function dots(OWN) {
  const own = new RegExp(`^(${OWN.join("|")})$`);
  const found = [];
  const hides = (v) => v !== "visible";
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
    const text = el.textContent.replace(/\s+/g, " ").trim();
    if (!text || el.closest("svg, script, style, textarea, [aria-hidden=true], [data-preview]")) continue;
    const css = getComputedStyle(el);
    const drawn = (css.textOverflow === "ellipsis" && hides(css.overflowX)) || (css.webkitLineClamp !== "none" && hides(css.overflowY));
    const written = [...el.childNodes].some((n) => n.nodeType === 3 && /(…|\.\.\.)["”»]*$/.test(n.data.trim())) && !own.test(text);
    const faded = css.maskImage !== "none" && el.scrollWidth > el.clientWidth + 1 && !el.querySelector("img, svg, button");
    if (!drawn && !written && !faded) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (faded) {
      const first = document.createRange();
      first.setStart(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode(), 0);
      first.setEnd(first.startContainer, 1);
      const begins = first.getBoundingClientRect();
      if (begins.left > r.left - 2 && begins.right < r.right + 2) continue;
    }
    found.push({ kind: drawn || written ? "dots" : "beginning", text: drawn || written ? text.slice(-60) : text.slice(0, 60), where: `${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/).slice(0, 6).join(".")}` });
  }
  return found;
}

/** One screen down; false at the end. */
const scrollOn = (page) =>
  page.evaluate(() => {
    const area = (el) => { const r = el.getBoundingClientRect(); return Math.max(0, r.width) * Math.max(0, r.height); };
    const el = [...document.querySelectorAll("*")]
      .filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.checkVisibility({ visibilityProperty: true }))
      .sort((a, b) => area(b) - area(a))[0];
    const before = el?.scrollTop;
    el?.scrollBy({ top: el.clientHeight * 0.85, behavior: "instant" });
    return !!el && el.scrollTop > before + 1;
  });

const shots = arg("shots");
if (shots) await mkdir(shots, { recursive: true });
const sizes = arg("size") ? [arg("size").split("x").map(Number)] : SIZES;
const names = arg("screen") ? arg("screen").split(",") : Object.keys(SCREENS);
const server = await serve();
const browser = await chromium.launch();
const faults = new Map();
const add = (what, where) => faults.set(what, (faults.get(what) ?? new Set()).add(where));

async function look(app, name, width) {
  for (let step = 0; step < DEEP; step++) {
    if (shots) await app.page.screenshot({ path: join(shots, `${name}-${width}-${step}.png`) });
    const see = async () => [...(await app.page.evaluate(dots, OWN)), ...(await app.page.evaluate(measure)).found];
    let found = await see();
    if (found.length) {
      // On a busy machine a name can be seen in the frame before it is measured.
      await app.page.waitForTimeout(400);
      const still = new Set((await see()).map((f) => f.where + f.text));
      for (const f of found) if (!still.has(f.where + f.text)) console.log(`for a moment only: ${f.where}, ${name} ${width}: ${f.text}`);
      found = found.filter((f) => still.has(f.where + f.text));
    }
    for (const f of found) add(`${f.kind}: ${f.where}`, `${name} ${width}: ${f.text}`);
    if (!(await scrollOn(app.page))) break;
    await app.page.waitForTimeout(150);
  }
}

async function walk(size, names, kid = false) {
  if (!names.length) return;
  const net = fakeNetwork({ long: true });
  net.extra = installed;
  const app = await openApp({ server, browser, size, net, playlist: names[0].startsWith("tv"), storage: kid ? { ...storage, ...child } : storage });
  // A child is taken to the children's page first.
  if (kid) await app.page.waitForTimeout(1500);
  for (const screen of names) {
    const frame = SCREENS[screen];
    const name = kid ? `kids-${screen}` : screen;
    const wrong = await visit(app, screen, typeof frame === "string" ? frame : longNames(frame));
    if (wrong) add(wrong, `${name} ${size[0]}`);
    await look(app, name, size[0]);
    for (const [part, open] of Object.entries(PARTS[name] ?? {})) {
      if (!(await open(app.page).then(() => true, () => false))) { add(`no way to open ${name}-${part}`, `${name} ${size[0]}`); continue; }
      await app.page.waitForTimeout(1200);
      await look(app, `${name}-${part}`, size[0]);
    }
    if (name === "search") await app.page.keyboard.press("Escape");
  }
  await app.context.close();
}

const started = Date.now();
const tv = names.filter((n) => n.startsWith("tv"));
const rest = names.filter((n) => !n.startsWith("tv"));
for (const size of sizes) {
  await Promise.all([
    walk(size, rest.filter((_, i) => i % 2 === 0)).then(() => walk(size, rest.filter((n) => n === "detail-series"), true)),
    walk(size, rest.filter((_, i) => i % 2 === 1)).then(() => walk(size, tv)),
  ]);
}
await browser.close();
server.stop();
for (const [what, where] of [...faults].sort()) console.log(`${what}\n      ${[...where].slice(0, 6).join("\n      ")}`);
console.log(`${names.length} screens × ${sizes.length} sizes in ${Math.round((Date.now() - started) / 1000)} s: ${faults.size || "no"} faults`);
process.exit(faults.size ? 1 : 0);
