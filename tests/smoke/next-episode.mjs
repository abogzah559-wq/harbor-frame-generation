// "Next" on Windows, with real files in a real player: a season of a debrid
// service with two episodes in one file, one that is on its own, and the largest
// file with a name that says nothing. The service and the addon are stand-ins.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { showFrame } from "../ui/show-frame.mjs";

const SHOW = "tt99999998";
/** Another one, whose sources are links without a name. */
const UNNAMED = "tt99999997";
const HASH = "5a0c1e2d3b4f5a0c1e2d3b4f5a0c1e2d3b4f5a0c";
const TITLES = ["Two Boats (1)", "Two Boats (2)", "The Pier", "Low Tide"];
const DOUBLE = "The.Harbor.Show.S01E01E02.Two.Boats.720p.mkv";
const THIRD = "The.Harbor.Show.S01E03.The.Pier.720p.mkv";
const FOURTH = "The.Harbor.Show.S01E04.Low.Tide.720p.mkv";
const LARGEST = "holiday final version b.mkv";

/** Runs in the page: what goes to the debrid service and to the lists of episodes
 *  is answered here. The rest of the way is real. */
function answerHere({ files, base, titles, hash }) {
  const send = window.fetch;
  const json = (v) => new Response(JSON.stringify({ status: 200, ok: true, body: JSON.stringify(v), contentType: "application/json" }), { headers: { "content-type": "application/json", "Tauri-Response": "ok" } });
  window.fetch = async (to, init) => {
    if (!/\/harbor_fetch$/.test(String(to?.url ?? to))) return send.call(window, to, init);
    const { args } = JSON.parse(init.body);
    const u = new URL(args.url);
    const show = u.hostname === "v3-cinemeta.strem.io" && /tt9999999[78]/.exec(u.pathname)?.[0];
    if (show)
      return json({ meta: { id: show, type: "series", name: "The Harbor Show", videos: titles.map((title, i) => ({ id: `${show}:1:${i + 1}`, season: 1, episode: i + 1, title, released: "2024-01-01T00:00:00.000Z" })) } });
    if (u.hostname !== "api.real-debrid.com") return send.call(window, to, init);
    if (u.pathname.endsWith("/user")) return json({ id: 1, username: "smoke", type: "premium", premium: 9e6, expiration: new Date(Date.now() + 9e9).toISOString() });
    if (u.pathname.endsWith("/addMagnet")) return json({ id: "T1" });
    if (u.pathname.includes("/torrents/info/"))
      return json({ id: "T1", filename: "The.Harbor.Show.S01.720p", hash, status: "downloaded", progress: 100, files: files.map((f, i) => ({ id: i + 1, path: `/${f.name}`, bytes: f.size, selected: 1 })), links: files.map((_, i) => `https://rd.example/${i}`) });
    if (u.pathname.endsWith("/unrestrict/link")) {
      const i = Number(/rd\.example(?:%2F|\/)(\d+)/i.exec(args.body)?.[1]);
      return json({ id: "U", filename: files[i].name, filesize: files[i].size, link: "", host: "", download: `${base}/file/${i}`, streamable: 1 });
    }
    return json([]);
  };
}

export async function nextEpisode(page, { ffmpeg, out, check, until, mpv, log, screenshot }) {
  const dir = path.join(out, "season");
  fs.mkdirSync(dir, { recursive: true });
  const make = (name, seconds, bitrate, chapters = []) => {
    const meta = path.join(dir, "chapters.txt");
    fs.writeFileSync(meta, [";FFMETADATA1", ...chapters.flatMap((at, i) => ["[CHAPTER]", "TIMEBASE=1/1", `START=${at}`, `END=${chapters[i + 1] ?? seconds}`, `title=Chapter ${i + 1}`])].join("\n"));
    execFileSync(ffmpeg, [
      ..."-v error -y -f lavfi -i testsrc2=s=128x72:r=24 -f lavfi -i sine=440:r=48000 -f ffmetadata -i".split(" "), meta,
      ..."-map 0 -map 1 -map_metadata 2 -map_chapters 2 -c:v libx264 -preset ultrafast -g 48 -c:a aac".split(" "), "-b:a", bitrate, "-t", String(seconds), path.join(dir, name),
    ]);
  };
  // Anything under two and a half minutes is taken for a "not ready yet" clip of a service.
  make(DOUBLE, 240, "64k", [0, 60, 121, 180]);
  make(THIRD, 200, "64k");
  make(FOURTH, 220, "64k");
  make(LARGEST, 400, "256k");
  // In no order, as services give them.
  const files = [FOURTH, LARGEST, DOUBLE, THIRD].map((name) => ({ name, at: path.join(dir, name), size: fs.statSync(path.join(dir, name)).size }));
  check("the file with the name that says nothing is the largest", files.every((f) => f.name === LARGEST || f.size < files[1].size));

  const asked = [];
  // One season as a pack; of the other one links without a name, for the fourth episode a wrong one first.
  const link = (quality, to) => ({ name: `Smoke ${quality}`, title: `The Harbor Show ${quality}`, url: `${base}/${to}` });
  const links = (n) => (n === 3 ? [link("720p", "file/3?a")] : [link("720p", "again/3?b"), link("480p", "file/0?c")]);
  const manifest = { id: "smoke.streams", name: "Smoke", version: "1.0.0", description: "", types: ["series"], idPrefixes: ["tt"], resources: ["stream"], catalogs: [] };
  const server = createServer((req, res) => {
    const json = (o) => (res.setHeader("content-type", "application/json"), res.end(JSON.stringify(o)));
    const file = /^\/(?:file|again)\/(\d)/.exec(req.url)?.[1];
    if (file) {
      const f = files[Number(file)];
      asked.push(f.name);
      const [from, to] = (/bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "") ?? [0, 0, ""]).slice(1);
      const [a, b] = [Number(from), to ? Number(to) : f.size - 1];
      res.writeHead(req.headers.range ? 206 : 200, { "content-type": "video/x-matroska", "accept-ranges": "bytes", "content-length": b - a + 1, ...(req.headers.range ? { "content-range": `bytes ${a}-${b}/${f.size}` } : {}) });
      return req.method === "HEAD" ? res.end() : fs.createReadStream(f.at, { start: a, end: b }).on("error", () => res.end()).pipe(res);
    }
    const [, show, episode] = /^\/stream\/series\/(tt\d+).*(?:%3A|:)(\d+)\.json/i.exec(req.url) ?? [];
    if (episode) return json({ streams: show === UNNAMED ? links(Number(episode)) : [{ name: "[RD+] Smoke\n720p", title: "The.Harbor.Show.S01.720p\n👤 9 💾 1 GB", infoHash: HASH }] });
    return json(manifest);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const before = await page.evaluate(
    (installed) => {
      const keys = ["harbor.onboarding", "harbor.installed-addons", "harbor.settings.shared", "harbor.settings"];
      const old = keys.map((k) => [k, localStorage.getItem(k)]);
      localStorage.setItem(keys[0], JSON.stringify({ onboarded: true, nudges: {} }));
      localStorage.setItem(keys[1], JSON.stringify(installed));
      for (const k of keys.slice(2)) localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) ?? "{}"), rdKey: "smoke", resumePrompt: false }));
      return old;
    },
    [{ id: manifest.id, transportUrl: `${base}/manifest.json`, installedAt: 1, manifest }],
  );
  const show = { type: "series", name: "المرفأ", releaseTitle: "The Harbor Show", releaseInfo: "2024–" };
  const open = (episode, id = SHOW) => page.evaluate(showFrame, { kind: "picker", meta: { id, ...show }, episode: { season: 1, episode, name: TITLES[episode - 1] }, autoPlay: true, intent: "play" });
  const said = () => log().split("\n").filter((l) => l.includes("[episode]"));
  /** What mpv plays, once it moves: the name of the file behind the link. */
  const plays = (want) =>
    until(`${want}`, async () => {
      const at = /\/(?:file|again)\/(\d)/.exec(String(await mpv(page, "path")))?.[1];
      return at != null && files[Number(at)].name === want && Number(await mpv(page, "time-pos")) > 0.5;
    }, 40);
  const next = async () => {
    const button = page.locator('button[aria-label="الحلقة التالية"]:not([disabled])').first();
    for (let i = 0; i < 20 && !(await button.isVisible().catch(() => false)); i++) {
      await page.mouse.move(300 + i * 7, 300);
      await page.waitForTimeout(300);
    }
    await button.click({ timeout: 5000 });
  };
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await until("the interface", () => page.evaluate(() => !!window.harbor?.navigate), 40);
    await page.evaluate(answerHere, { files: files.map(({ name, size }) => ({ name, size })), base, titles: TITLES, hash: HASH });

    await open(1);
    check("the first episode is the file with two in it", await plays(DOUBLE), `${await mpv(page, "path")} ${asked.join(", ")}`);
    const words = async () => (await page.evaluate(() => document.body.innerText)).replaceAll("ـ", "");
    await page.mouse.move(320, 320);
    check("the title says both", await until("the title", async () => /ح1–2/.test(await words()), 10));
    await screenshot("1c-double");
    await next();
    check("next goes to the third episode, in another file", await plays(THIRD), `${await mpv(page, "path")}`);
    await next();
    check("and then to the fourth", await plays(FOURTH), `${await mpv(page, "path")}`);

    await open(2);
    const half = await until("the second half", async () => (await plays(DOUBLE)) && Number(await mpv(page, "time-pos")) >= 121, 45);
    check("the second episode starts at its chapter", half, `time-pos ${await mpv(page, "time-pos")} of ${await mpv(page, "duration")}`);
    await next();
    check("next from the second half is the third", await plays(THIRD), `${await mpv(page, "path")}`);

    const sofar = asked.length;
    await open(9);
    const why = await until("the reason", async () => /ليست فيها هذه الحلقة/.test(await words()), 40);
    check("an episode that is not there is not played, and the page says so", why && asked.length === sofar, asked.slice(sofar).join(", "));
    check("the largest file was never opened", !asked.includes(LARGEST));
    await screenshot("1d-missing");

    // The same file again under another link: only mpv can tell, by its size and length.
    await open(3, UNNAMED);
    await plays(THIRD);
    await page.waitForTimeout(1500);
    await next();
    check("the file of the episode before is turned down for the next source", await plays(FOURTH), said().slice(-3).join(" | "));
    check("the log says it", said().some((l) => /the file of S1E3, turned down/.test(l)), said().slice(-3).join(" | "));
    const lines = said();
    check("the log has a line for each episode, without links", lines.length >= 6 && lines.every((l) => !/https?:|127\.0\.0\.1|5a0c1e2d3b4f/.test(l)), lines[0]);
  } catch (e) {
    await screenshot("1e-next-episode-stopped");
    throw e;
  } finally {
    await page.evaluate(showFrame, { kind: "home" }).catch(() => {});
    await page.evaluate((old) => old.forEach(([k, v]) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v))), before).catch(() => {});
    await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
    server.close();
    server.closeAllConnections?.();
    await page.waitForTimeout(1500);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
