// Photographs what the tour cannot reach by itself: menus, dialogs, lists of
// sources, the lower half of long pages and every settings section.
//
//   node tests/ui/states.mjs <folder> [--size=1920x1080] [--only=menu,player]
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { leftInEnglish } from "./english.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const out = process.argv[2];
const [width, height] = (arg("size") ?? "1920x1080").split("x").map(Number);
const only = arg("only")?.split(",");
await mkdir(out, { recursive: true });

const json = (v) => ({ status: 200, contentType: "application/json", body: JSON.stringify(v) });
const manifest = { id: "test.addon", version: "1.0.0", name: "Test Addon", description: "Sources for tests.", resources: ["stream", "subtitles"], types: ["movie", "series"], idPrefixes: ["tt", "tmdb"] };
const source = (name, file, size, seeds, url = true) => ({ name, title: `${file}\n👤 ${seeds} 💾 ${size} GB ⚙️ Tracker`, behaviorHints: { filename: file, videoSize: size * 1e9 }, ...(url ? { url: `https://addon.test/${file}` } : { infoHash: "a".repeat(40) }) });
const net = fakeNetwork();
net.extra = (url) => {
  const u = new URL(url);
  if (u.hostname !== "addon.test") return null;
  if (u.pathname.endsWith("manifest.json")) return json(manifest);
  if (u.pathname.includes("/subtitles/")) return json({ subtitles: [{ id: "1", lang: "ara", url: "https://addon.test/1.srt" }, { id: "2", lang: "eng", url: "https://addon.test/2.srt" }] });
  return json({
    streams: [
      source("[RD+] Test 4K HDR", "The.Film.2026.2160p.UHD.BluRay.x265.HDR.DTS-HD.MA.7.1-GRP.mkv", 58.2, 210),
      source("[RD+] Test 4K", "The.Film.2026.2160p.WEB-DL.DV.HDR.DDP5.1.H.265-ABC.mkv", 18.4, 1200),
      source("[RD+] Test 1080p", "The.Film.2026.1080p.BluRay.x264.DTS-GRP.mkv", 12.1, 540),
      source("Test 1080p", "The.Film.2026.1080p.WEB-DL.DDP5.1.H.264-XYZ.mkv", 6.3, 2310, false),
      source("Test 720p", "The.Film.2026.720p.WEB-DL.AAC2.0.H.264-XYZ.mkv", 2.1, 320, false),
    ],
  });
};
const film = { id: "tt0001001", type: "movie", name: "فيلم رقم 1", releaseInfo: "2026", poster: "https://image.tmdb.org/t/p/w342/p1001.png", background: "https://image.tmdb.org/t/p/original/b1001.png", description: "قصة الفيلم رقم 1." };
const show = { ...film, id: "tmdb:tv:2001", type: "series", name: "مسلسل رقم 1", poster: "https://image.tmdb.org/t/p/w342/p2001.png" };
const tracks = [
  { type: "video", id: 1, selected: true },
  { type: "audio", id: 1, lang: "ara", selected: true, codec: "aac", "demux-channel-count": 2 },
  { type: "audio", id: 2, lang: "eng", title: "Commentary", codec: "eac3", "demux-channel-count": 6 },
  { type: "sub", id: 1, lang: "ara", title: "العربية", selected: true, codec: "subrip" },
  { type: "sub", id: 2, lang: "eng", title: "English SDH", codec: "subrip" },
];
const launch = (o = {}) =>
  open({
    width, height, route: net.route, settings: { tmdbKey: "test", ...o.settings },
    storage: { ...net.signedIn, "harbor.addons.seeded.v1": "1", "harbor.installed-addons": JSON.stringify([{ id: manifest.id, transportUrl: "https://addon.test/manifest.json", manifest }]), ...o.storage },
    invoke: {
      mpv_probe: { available: true, binary: "libmpv", version: "0.40", error: null },
      mpv_start: { __fn: `() => { setTimeout(() => { const e = (d) => window.__uiEmit("mpv://event", d); e({ event: "file-loaded" }); for (const [name, data] of Object.entries({ duration: 1440, "time-pos": 300, pause: false, width: 1920, height: 1080, "track-list": ${JSON.stringify(tracks)} })) e({ event: "property-change", name, data }); }, 100); }` },
    },
  });

let app = await launch();
let { page } = app;
const wait = (ms) => page.waitForTimeout(ms);
const english = new Map();
const shot = async (name) => {
  await page.screenshot({ path: join(out, `${name}-${width}.png`) });
  for (const text of await leftInEnglish(page)) english.set(text, [...(english.get(text) ?? []), name]);
};
const click = (what) => page.locator(what).first().click({ timeout: 5000 });
const scrollTo = (y) => page.evaluate((top) => { const all = [...document.querySelectorAll("main, [data-scroll], #root div")].filter((e) => e.scrollHeight > e.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.checkVisibility()); all.sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth); all[0]?.scrollTo({ top }); }, y);
const states = {
  menu: async () => { await app.show({ kind: "home" }); await wait(2500); await click(".harbor-menu-fab"); await wait(700); await shot("menu"); await page.keyboard.press("Escape"); await wait(400); },
  home: async () => { await app.show({ kind: "home" }); await wait(1500); for (const y of [700, 1700, 2700]) { await scrollTo(y); await wait(1200); await shot(`home-${y}`); } await scrollTo(700); await wait(500); await page.locator("main button:has(img)").filter({ visible: true }).nth(9).hover().catch(() => {}); await wait(700); await page.mouse.down({ button: "right" }); await page.mouse.up({ button: "right" }); await wait(500); await shot("context-menu"); await page.keyboard.press("Escape"); },
  detail: async () => { await app.show({ kind: "meta", meta: { ...film, id: "tmdb:movie:1001" } }); await wait(2000); const more = await page.locator('button[aria-label="إجراءات أخرى"]').filter({ visible: true }).last().click({ timeout: 3000 }).then(() => true, () => false); await wait(500); await shot("detail-more"); if (more) await page.keyboard.press("Escape"); for (const y of [800, 1700, 2600]) { await scrollTo(y); await wait(900); await shot(`detail-${y}`); } },
  series: async () => { await app.show({ kind: "meta", meta: show }); await wait(2000); for (const y of [800, 1800]) { await scrollTo(y); await wait(900); await shot(`series-${y}`); } },
  picker: async () => { await app.show({ kind: "picker", meta: film, intent: "play" }); await wait(4000); await shot("sources"); await scrollTo(600); await wait(400); await shot("sources-600"); },
  results: async () => { await app.show({ kind: "home" }); await wait(500); await page.evaluate(() => window.harbor.search()); await wait(400); await page.keyboard.type("فيلم"); await wait(3000); await shot("search-results"); await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await wait(300); },
  player: async () => {
    await app.emit("harbor:open-file", "C:\\Films\\فيلم.mkv"); await wait(2500);
    for (const [name, label] of [["audio", "الصوت"], ["subtitles", "ترجم"], ["speed", "السرعة"], ["boost", "الفريمات"], ["sources", "مصدر"]]) {
      await page.mouse.move(width / 2, height / 2 + Math.random() * 9); await wait(300);
      const b = page.locator(`button[aria-label*="${label}"]`).last();
      if (!(await b.click({ timeout: 2500 }).then(() => true, () => false))) { console.log("no button", name); continue; }
      await wait(700); await shot(`player-${name}`); await page.keyboard.press("Escape"); await wait(300);
    }
  },
  settings: async () => {
    await app.show({ kind: "settings" }); await wait(1200);
    const items = page.locator("nav button, aside button"); const n = await items.count(); let k = 0;
    for (let i = 0; i < n; i++) { const text = (await items.nth(i).innerText().catch(() => "")).trim(); if (!text || !(await items.nth(i).isVisible())) continue; if (!(await items.nth(i).click({ timeout: 1500 }).then(() => true, () => false))) continue; await wait(600); await shot(`settings-${String(++k).padStart(2, "0")}`); console.log(`settings-${String(k).padStart(2, "0")}: ${text.split("\n")[0]}`); }
  },
  together: async () => { await app.show({ kind: "home" }); await wait(800); await page.locator("header button, [data-tauri-drag-region] button").filter({ has: page.locator("svg.lucide-users") }).first().click({ timeout: 5000 }); await wait(800); await shot("together"); await page.keyboard.press("Escape"); },
  addon: async () => { await app.show({ kind: "addons" }); await wait(1500); for (const y of [900, 1900]) { await scrollTo(y); await wait(800); await shot(`addons-${y}`); } },
  welcome: async () => {
    await app.close(); app = await launch({ storage: { "harbor.onboarding": "{}" } }); ({ page } = app); await wait(4000); await shot("welcome-1");
    for (let i = 2; i < 9; i++) { const next = page.locator('button').filter({ hasText: /^(ابدأ الآن|التالي|متابعة|تخطي|كمّل|ابدأ)/ }).filter({ visible: true }).last(); if (!(await next.click({ timeout: 2500 }).then(() => true, () => false))) break; await wait(900); await shot(`welcome-${i}`); }
  },
};
await page.waitForFunction(() => window.harbor?.navigate);
for (const [name, run] of Object.entries(states)) {
  if (only && !only.includes(name)) continue;
  await run().catch((e) => console.log(`${name}: ${e.message.split("\n")[0]}`));
}
for (const e of new Set(app.errors.filter((x) => !/Failed to load resource/.test(x)))) console.log("error:", e.slice(0, 200));
for (const [text, where] of english) console.log(`left in english: ${text}  (${where.slice(0, 4).join(", ")})`);
await app.close();
process.exit(english.size ? 1 : 0);
