// "Next" in the player with a pack that has two episodes in one file: every press
// opens another file, an episode the pack does not have is never the largest one,
// and a link that turns out to be the episode before is left for the next source.
// The debrid service, the addon and mpv are stand-ins.
//
//   pnpm build && node tests/ui/next-episode.mjs [part]   (SHOTS=dir keeps pictures)
import { writeFileSync } from "node:fs";
import { fakeNetwork } from "./fake-network.mjs";
import { CURRENT, open } from "./harness.mjs";

let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}
const only = process.argv[2];
const part = (name, run) => (!only || only === name ? run() : undefined);
const json = (v) => ({ status: 200, contentType: "application/json", body: JSON.stringify(v) });
const GB = 1024 ** 3;
const HASH = "0e1efaf57634d73d03ab1f1d41d1c4fe1a2b3c4d";
const manifest = { id: "test.addon", version: "1.0.0", name: "Test Addon", resources: ["stream"], types: ["series"], idPrefixes: ["tt"] };
const SHOW = { id: "tt0000101", type: "series", name: "السلسلة", releaseTitle: "The Series", releaseInfo: "2024–", poster: "https://pics.test/tall/1.png", background: "https://pics.test/wide/1.png" };
const NAMES = ["Long Night (1)", "Long Night (2)", "The Harbor", "A Letter Home", "Last Light"];
const VIDEOS = NAMES.map((title, i) => ({ id: `tt0000101:1:${i + 1}`, season: 1, episode: i + 1, title, released: "2024-01-01T00:00:00.000Z" }));
/** In no order, with the double the largest. */
const PACK = [
  ["The.Series.S01E04.A.Letter.Home.1080p.mkv", 1.1],
  ["Sample/sample.mkv", 0.03],
  ["The.Series.S01E01E02.Long.Night.1080p.mkv", 2.4],
  ["The.Series.S01E05.Last.Light.1080p.mkv", 1.2],
  ["The.Series.S01E03.The.Harbor.1080p.mkv", 1.3],
];

/** Runs in the page: an mpv that says how long and how large the file is. */
function startMpv() {
  const prop = (name, data) => window.__uiEmit("mpv://event", { event: "property-change", name, data });
  const url = window.__uiCalls.filter((c) => c.cmd === "mpv_start" || (c.cmd === "mpv_command" && c.args.cmd[0] === "loadfile")).at(-1);
  const at = url.cmd === "mpv_start" ? (url.args.args ?? url.args).url : url.args.cmd[1];
  (window.__opened ??= []).push(at);
  clearInterval(window.__tick);
  setTimeout(() => {
    window.__uiEmit("mpv://event", { event: "file-loaded" });
    prop("duration", 1440);
    prop("file-size", 700_000_000 + (window.__bytes?.[at.split("/").pop()] ?? [...at].reduce((n, c) => n + c.charCodeAt(0), 0)));
    prop("dwidth", 1920);
    prop("dheight", 1080);
    let pos = 30;
    window.__tick = setInterval(() => prop("time-pos", (pos += 0.2)), 200);
  }, 150);
}

async function start({ streams, episode = 1, bytes }) {
  const net = fakeNetwork();
  const files = PACK.map(([path, gb], i) => ({ id: i + 1, path: `/${path}`, bytes: Math.round(gb * GB), selected: path.startsWith("Sample") ? 0 : 1 }));
  const links = files.filter((f) => f.selected).map((f) => `https://rd.test/file/${f.id}`);
  net.extra = (address, req) => {
    const u = new URL(address);
    if (u.hostname === "v3-cinemeta.strem.io") return json({ meta: { ...SHOW, name: "The Series", videos: VIDEOS } });
    if (u.hostname === "api.real-debrid.com") {
      const p = u.pathname;
      if (p.endsWith("/user")) return json({ id: 1, username: "viewer", type: "premium", premium: 9e6, expiration: new Date(Date.now() + 9e9).toISOString() });
      if (p.endsWith("/addMagnet")) return json({ id: "T1" });
      if (p.includes("/torrents/info/")) return json({ id: "T1", filename: "The.Series.S01.1080p", hash: HASH, status: "downloaded", progress: 100, files, links });
      if (p.endsWith("/unrestrict/link")) {
        const id = Number(/file(?:%2F|\/)(\d+)/i.exec(req?.body ?? "")?.[1]);
        const f = files[id - 1];
        return json({ id: "U", filename: f.path.slice(1), filesize: f.bytes, link: "", host: "", download: `https://rd.test/play/${id}`, streamable: 1 });
      }
      return json([]);
    }
    if (u.hostname === "rd.test") return { status: 200, contentType: "video/x-matroska", body: "0".repeat(1000) };
    if (u.hostname !== "addon.test") return null;
    if (u.pathname.endsWith("manifest.json")) return json(manifest);
    if (!u.pathname.includes("/stream/")) return json({ meta: null });
    return json({ streams: streams(Number(/(?:%3A|:)(\d+)\.json$/.exec(address)?.[1])) });
  };
  const app = await open({
    width: 1600, height: 900,
    route: net.route,
    invoke: {
      mpv_probe: { available: true, binary: "libmpv", version: "0.40", error: null },
      mpv_start: startMpv,
      mpv_command: { __fn: `(a) => { if (a.cmd[0] === "loadfile") (${startMpv})(); }` },
    },
    settings: { ...CURRENT, rdKey: "RD-KEY", streamFilterLevel: "off", pickerLayout: "stremio", contentAdvisoryToast: false, resumePrompt: false },
    storage: { "harbor.addons.seeded.v1": "1", "harbor.installed-addons": JSON.stringify([{ id: "test.addon", transportUrl: "https://addon.test/manifest.json", manifest }]) },
  });
  const { page } = app;
  const said = [];
  page.on("console", (m) => m.text().startsWith("[episode]") && said.push(m.text()));
  await page.waitForFunction(() => window.harbor?.navigate);
  await page.evaluate((b) => (window.__bytes = b), bytes);
  const ep = { season: 1, episode, name: VIDEOS[episode - 1]?.title };
  if (!(await app.show({ kind: "picker", meta: SHOW, episode: ep, autoPlay: true, intent: "play" }))) throw new Error("no page");
  const opened = () => page.evaluate(() => (window.__opened ?? []).map((u) => u.split("/").pop()));
  return {
    ...app, said, opened,
    /** Waits until so many files were opened. */
    played: async (n) => {
      await page.waitForFunction((k) => (window.__opened ?? []).length >= k, n, { timeout: 25_000 }).catch(() => {});
      await page.waitForTimeout(900);
      return opened();
    },
    next: async () => {
      await page.mouse.move(400 + Math.random() * 300, 500);
      const button = page.locator('button[aria-label="الحلقة التالية"]:visible').first();
      await button.waitFor({ timeout: 10_000 });
      await button.click();
    },
  };
}
const shot = async (app, name) => process.env.SHOTS && writeFileSync(`${process.env.SHOTS}/${name}.png`, await app.page.screenshot());
const own = (app) => app.errors.filter((e) => !/Failed to load resource/.test(e));
const file = (id) => PACK[Number(id) - 1]?.[0];

await part("pack", async () => {
  const pack = () => [{ name: "[RD+] Test 1080p", title: "The.Series.S01.1080p\n💾 6 GB 👤 21", infoHash: HASH }];
  const app = await start({ streams: pack });
  await app.played(1);
  await app.page.mouse.move(500, 500);
  await app.page.waitForTimeout(500);
  const text = (await app.page.locator("body").innerText()).replaceAll("ـ", "");
  check("the file with both halves plays, and says so", file((await app.opened())[0]) === PACK[2][0] && /ح1–2/.test(text), `${(await app.opened()).map(file)}`);
  await shot(app, "next-double");
  for (const n of [2, 3, 4]) {
    await app.next();
    await app.played(n);
  }
  const all = (await app.opened()).map(file);
  check("next goes to 3, 4 and 5, every one in its own file", all.join() === [2, 4, 0, 3].map((i) => PACK[i][0]).join(), all.join(", "));
  await app.page.mouse.move(520, 480);
  await app.page.waitForTimeout(600);
  const last = app.page.locator('button[aria-label="الحلقة التالية"]:visible');
  check("after the last one there is no next", (await last.count()) === 0 || (await last.first().isDisabled()));
  check("the log has a line for each, without a link", app.said.length >= 4 && app.said.every((l) => !/https?:|RD-KEY|0e1efaf57/.test(l)), app.said[1]);
  check("no console errors", own(app).length === 0, own(app).slice(0, 2).join(" | "));
  await app.close();
});

await part("missing", async () => {
  const app = await start({ episode: 9, streams: () => [{ name: "[RD+] Test 1080p", title: "The.Series.S01.1080p\n💾 6 GB 👤 21", infoHash: HASH }] });
  const says = app.page.getByText("ليست فيها هذه الحلقة").first();
  const told = await says.waitFor({ timeout: 25_000 }).then(() => true, () => false);
  check("an episode the pack does not have is not played, and the page says why", told && (await app.opened()).length === 0, `${(await app.opened()).map(file)}`);
  await shot(app, "next-missing");
  await app.close();
});

await part("same", async () => {
  // Links that say nothing. For the second episode the first one is the wrong file.
  const link = (n) => ({ name: "Test 1080p", title: "The Series 1080p", url: `https://rd.test/play/${n}` });
  const app = await start({ episode: 3, bytes: { a3: 1, wrong4: 1, b4: 2 }, streams: (n) => (n === 3 ? [link("a3")] : [link(`wrong${n}`), link(`b${n}`)]) });
  await app.played(1);
  await app.next();
  const all = await app.played(3);
  check("the same file again is left for the next source", all.join() === "a3,wrong4,b4", all.join());
  check("and the log says it", app.said.some((l) => /the file of S1E3, turned down/.test(l)), app.said.join(" | "));
  await app.page.waitForTimeout(1500);
  check("then it stays", (await app.opened()).length === 3);
  check("no console errors", own(app).length === 0, own(app).slice(0, 2).join(" | "));
  await app.close();
});

if (failed) process.exit(1);
