/**
 * Smoke test of the installed Windows app, driven from outside through
 * WebView2's debugging port: the app itself holds no test code. The port is
 * opened by a machine policy, the only way an app that sets its own browser
 * arguments leaves (the workflow runs as administrator).
 *
 *   node tests/smoke/smoke.mjs <folder with harbor.exe> <output folder>
 *
 * Opens the app, lets a film with English subtitles get Arabic ones by itself,
 * goes from episode to episode of a season with two in one file, saves an audio
 * device that no longer exists, plays a short clip (picture, sound, embedded
 * subtitles) the way a double-clicked file does, then switches Boost on. Writes
 * result.json, both logs and screenshots.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { showFrame } from "../ui/show-frame.mjs";
import { nextEpisode } from "./next-episode.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const [dir, out] = process.argv.slice(2).map((p) => path.resolve(p));
fs.mkdirSync(out, { recursive: true });
const exe = path.join(dir, fs.readdirSync(dir).find((f) => /^harbor\.exe$/i.test(f)) ?? "harbor.exe");
const data = path.join(process.env.LOCALAPPDATA, "app.harbor", "boost");
const PORT = 9333;
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail === "" ? "" : `: ${String(detail).slice(0, 400)}`}`);
}

async function until(what, f, seconds, every = 500) {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) {
    try {
      last = await f();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(every);
  }
  console.log(`     (waited ${seconds} s for ${what}; last: ${String(last).slice(0, 200)})`);
  return null;
}

function screenshot(name) {
  const file = path.join(out, `${name}.png`);
  const ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing;$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$i=New-Object System.Drawing.Bitmap $b.Width,$b.Height;[System.Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size);$i.Save('${file}')`;
  try {
    execFileSync("powershell", ["-NoProfile", "-Command", ps]);
  } catch (e) {
    console.log("     screenshot failed", e.message);
  }
}

async function launch(...args) {
  const app = spawn(exe, args, { stdio: "ignore" });
  let exit = null;
  app.on("exit", (code, signal) => (exit = code ?? signal));
  const browser = await until("the debugging port", () => chromium.connectOverCDP(`http://127.0.0.1:${PORT}`), 60);
  if (!browser) throw new Error(`the app did not open (exit code ${exit})`);
  const page = await until(
    "the main window",
    async () => {
      for (const p of browser.contexts().flatMap((c) => c.pages())) {
        if (await p.evaluate(() => window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label === "main").catch(() => false)) return p;
      }
    },
    40,
  );
  if (!page) throw new Error("no main window");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return {
    page,
    errors,
    running: () => exit == null,
    close: async () => {
      await browser.close().catch(() => {});
      app.kill();
      await until("the app to close", () => exit != null, 15);
      await sleep(2500);
    },
  };
}

const invoke = (page, cmd, args = {}) => page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a), [cmd, args]);
const mpv = (page, name) => invoke(page, "mpv_get_property", { name }).catch(() => null);
const read = (f) => (fs.existsSync(path.join(data, f)) ? fs.readFileSync(path.join(data, f), "utf8") : "");

// The release that is tested; a test build has no number.
const [, build, trial] = /^boost-(\d+)(-rc\d+)?$/.exec(process.env.TAG ?? "") ?? [];
const RUNTIME = ["msvcp140.dll", "msvcp140_atomic_wait.dll", "vcomp140.dll"];
/** The version of a program file (VS_FIXEDFILEINFO), or -1. */
const version = (file) => {
  if (!fs.existsSync(file)) return -1;
  const bytes = fs.readFileSync(file);
  const at = bytes.indexOf(Buffer.from([0xbd, 0x04, 0xef, 0xfe, 0, 0, 1, 0]));
  return at < 0 ? -1 : bytes.readUInt32LE(at + 8) * 2 ** 32 + bytes.readUInt32LE(at + 12);
};

/** The subtitles mpv has, asked for one by one: a whole list comes as text. */
async function subtitles(page) {
  const list = [];
  const count = Number(await mpv(page, "track-list/count"));
  for (let i = 0; i < count; i++) {
    const of = (what) => mpv(page, `track-list/${i}/${what}`);
    if ((await of("type")) !== "sub") continue;
    list.push({ id: await of("id"), title: String((await of("title")) ?? ""), file: String((await of("external-filename")) ?? ""), selected: (await of("selected")) === "yes" });
  }
  return list;
}

/** Runs in the page: the app's requests to the translator are answered here. The
 *  rest of the way is real: each request leaves through the page's own fetch. */
function translateHere() {
  const send = window.fetch;
  window.__translated = 0;
  window.fetch = async (to, init) => {
    if (!/\/harbor_fetch$/.test(String(to?.url ?? to))) return send.call(window, to, init);
    const { args } = JSON.parse(init.body);
    if (!/translate_a\/t/.test(args.url)) return send.call(window, to, init);
    const lines = new URLSearchParams(args.body).getAll("q");
    window.__translated += lines.length;
    const body = JSON.stringify(lines.map((l) => [`سطر ${l.match(/\d+/)?.[0] ?? ""}`, "en"]));
    return new Response(JSON.stringify({ status: 200, ok: true, body, contentType: "application/json" }), {
      headers: { "content-type": "application/json", "Tauri-Response": "ok" },
    });
  };
}

/** Nobody presses anything: a film with English built in, an addon with English,
 *  and what an older version had saved against Arabic. */
async function arabicByItself(page) {
  const id = "tt99999999";
  const file = path.join(out, "english.mkv");
  const time = (s) => `00:0${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")},000`;
  const srt = Array.from({ length: 50 }, (_, i) => `${i + 1}\n${time(1 + i * 4)} --> ${time(4 + i * 4)}\nLine ${i}.\n`).join("\n");
  fs.writeFileSync(path.join(out, "english.srt"), srt);
  execFileSync(path.join(dir, "ffmpeg.exe"), [
    ..."-v error -y -f lavfi -i testsrc2=s=128x72:r=24 -f lavfi -i sine=440:r=48000".split(" "), "-i", path.join(out, "english.srt"),
    ..."-t 200 -map 0 -map 1 -map 2 -c:v libx264 -preset ultrafast -g 48 -c:a aac -c:s srt -metadata:s:a:0 language=eng -metadata:s:s:0 language=eng -disposition:s:0 default".split(" "), file,
  ]);

  const asked = [];
  const manifest = { id: "smoke.subtitles", name: "Smoke subtitles", version: "1.0.0", description: "", types: ["movie"], idPrefixes: ["tt"], resources: ["subtitles"], catalogs: [] };
  const addon = createServer((req, res) => {
    asked.push(req.url);
    const json = (o) => (res.setHeader("content-type", "application/json"), res.end(JSON.stringify(o)));
    if (req.url.endsWith(".srt")) return res.end(srt);
    if (req.url.startsWith("/subtitles/")) return json({ subtitles: [{ id: "1", lang: "eng", url: `${base}/addon.srt` }] });
    return json(manifest);
  });
  await new Promise((r) => addon.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${addon.address().port}`;

  const before = await page.evaluate(
    ({ id, installed }) => {
      const keys = ["harbor.onboarding", "harbor.installed-addons", "harbor.player.prefs.v1"];
      const old = keys.map((k) => [k, localStorage.getItem(k)]);
      for (const key of ["harbor.settings.shared", "harbor.settings"]) {
        const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
        delete saved._aiAutoOnV1;
        localStorage.setItem(key, JSON.stringify({ ...saved, aiAutoTranslate: false, subtitlesOffByDefault: true }));
      }
      localStorage.setItem(keys[0], JSON.stringify({ onboarded: true, nudges: {} }));
      localStorage.setItem(keys[1], JSON.stringify(installed));
      localStorage.setItem(keys[2], JSON.stringify({ [id]: { subsOff: true, ownSubLang: true, subLang: "eng", updatedAt: 1 } }));
      return old;
    },
    { id, installed: [{ id: manifest.id, transportUrl: `${base}/manifest.json`, installedAt: 1, manifest }] },
  );
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await until("the interface", () => page.evaluate(() => !!window.harbor?.navigate), 40);
    await page.evaluate(translateHere);
    const src = { meta: { id, type: "movie", name: "Film" }, imdbId: id, imdbIdVerified: true, url: file, title: "Film", notWebReady: true };
    check("a film opens", await until("the player", () => page.evaluate(showFrame, { kind: "player", src }), 20));

    const ours = async () => (await subtitles(page)).some((t) => t.selected && /[\\/]ai-subs[\\/]/.test(t.file));
    const seen = async () => JSON.stringify((await subtitles(page)).map((t) => `${t.id}${t.selected ? "*" : ""} ${t.title}`));
    check("Arabic subtitles start by themselves", await until("our subtitle", ours, 60), await seen());
    const shown = () => page.evaluate(() => document.querySelector("[data-subtitle]")?.innerText ?? "");
    check("an Arabic line is on screen", await until("the line", async () => /سطر/.test((await shown()) + (await mpv(page, "sub-text"))), 20), await shown());
    check("its lines come from the stand-in", (await page.evaluate(() => window.__translated)) > 0);

    const theirs = await until("the addon's subtitle", async () => (await subtitles(page)).find((t) => t.file && t.title.includes(manifest.name)), 60);
    check("the addon's subtitle is found", theirs, asked.join(" "));
    if (theirs) {
      await invoke(page, "mpv_set_property", { name: "sid", value: Number(theirs.id) });
      await sleep(1000);
      const back = await until("our subtitle", ours, 15);
      await sleep(5000);
      check("an addon's subtitle that is selected without a press does not stay", back && (await ours()), await seen());
    }
    const why = "[ai-sub] auto: started (from the built-in en subtitle)";
    check("the log says why Arabic started", await until("the log line", () => read("player-log.txt").includes(why), 20));
    screenshot("1b-arabic");
  } finally {
    await page.evaluate(showFrame, { kind: "home" }).catch(() => {});
    await page.evaluate((old) => old.forEach(([k, v]) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v))), before).catch(() => {});
    addon.close();
    fs.rmSync(file, { force: true });
  }
}

const POLICY = "HKLM\\Software\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments";

try {
  execFileSync("reg", ["add", POLICY, "/v", "harbor.exe", "/d", `--remote-debugging-port=${PORT} --remote-allow-origins=*`, "/f"]);
  // Picture, sound and a subtitle track, made with the app's own ffmpeg.
  const clip = path.join(out, "clip.mkv");
  const srt = path.join(out, "clip.srt");
  fs.writeFileSync(srt, "1\n00:00:01,000 --> 00:01:00,000\nسطر تجربة 123\n");
  execFileSync(path.join(dir, "ffmpeg.exe"), [
    ..."-v error -y -f lavfi -i testsrc2=s=128x72:r=24 -f lavfi -i sine=440:r=48000".split(" "), "-i", srt,
    ..."-t 240 -map 0 -map 1 -map 2 -c:v libx264 -preset ultrafast -g 48 -c:a aac -c:s srt -metadata:s:s:0 language=ara".split(" "), clip,
  ]);
  check("bundled ffmpeg works", fs.statSync(clip).size > 10_000);

  let app = await launch();
  const drawn = await until("the interface", () => app.page.evaluate(() => (document.getElementById("root")?.innerText ?? "").length > 40), 40);
  check("the interface draws", drawn, await app.page.evaluate(() => document.getElementById("root")?.innerText.slice(0, 120)));
  check("the interface is right to left", (await app.page.evaluate(() => document.documentElement.dir)) === "rtl");
  // The font comes packed since boost-16. This computer does not have it, so what
  // loads here is Harbor's own.
  const packed = fs.existsSync(path.join(dir, "fonts", "thmanyah.pak"));
  if (!packed) {
    if (Number(build) >= (trial ? 17 : 16)) check("the Thmanyah font comes with the installer", false);
    else console.log("     no Thmanyah font in this installer: its checks are skipped");
  } else {
    const font = await app.page.evaluate(async () => {
      const faces = [...document.fonts].filter((f) => f.family.replace(/["']/g, "") === "Thmanyah");
      const loaded = await Promise.all(faces.map((f) => f.load().then(() => f.weight, () => null)));
      return { loaded, used: getComputedStyle(document.body).fontFamily };
    });
    check("the Thmanyah font loads in every weight", font.loaded.length === 5 && font.loaded.every(Boolean) && /thmanyah/i.test(font.used), JSON.stringify(font));
  }
  screenshot("1-first-start");
  if (build && Number(build) < 22) console.log("     pictures through the Rust side since boost-22: not tested here");
  else {
    // From a host that lets no web page read its pictures: all of it, its start
    // alone, one that is stopped, and something that is no picture.
    const pictures = await app.page.evaluate(async () => {
      const ask = (q, how) => fetch(`http://harborpic.localhost/?${new URLSearchParams(q)}`, how);
      const u = "https://images.metahub.space/poster/medium/tt0111161/img";
      const out = {};
      const whole = await (await ask({ u, t: "whole" })).blob();
      out.whole = [whole.size, whole.type, (await createImageBitmap(whole)).width];
      out.start = (await (await ask({ u, t: "start", n: 4096 })).arrayBuffer()).byteLength;
      const given = ask({ u: "https://images.metahub.space/background/big/tt0111161/img", t: "stopped" }).then((r) => r.status);
      await ask({ stop: "stopped" }).then((r) => (out.stop = r.status));
      out.stopped = await given;
      out.other = (await ask({ u: "https://github.com/", t: "page" })).status;
      out.app = performance.getEntriesByType("resource").filter((e) => e.name.startsWith("http://harborpic.localhost/?u=")).length;
      return out;
    }).catch((e) => ({ error: String(e) }));
    check("pictures come through the Rust side", pictures.whole?.[0] > 5000 && pictures.whole[2] > 100 && pictures.start > 0 && pictures.start <= 4096, JSON.stringify(pictures));
    check("one that is no longer wanted is stopped, and nothing but pictures is handed out", pictures.stop === 204 && [200, 499].includes(pictures.stopped) && pictures.other >= 400, JSON.stringify(pictures));
  }
  if (build && Number(build) < 20) console.log("     Arabic starts by itself since boost-20: not tested here");
  else await arabicByItself(app.page).catch((e) => check("the Arabic subtitles were tested to the end", false, e.stack));
  if (build && Number(build) < 23) console.log("     episodes are told by their names since boost-23: not tested here");
  else {
    const tools = { ffmpeg: path.join(dir, "ffmpeg.exe"), out, check, until, mpv, screenshot, log: () => read("player-log.txt") };
    await nextEpisode(app.page, tools).catch((e) => check("the next episodes were tested to the end", false, e.stack));
  }
  await app.page.evaluate(() => {
    // The first profile's settings live under "shared"; "harbor.settings" is only a copy.
    const gone = "wasapi/{00000000-dead-beef-0000-000000000000}";
    for (const key of ["harbor.settings.shared", "harbor.settings"]) {
      const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
      localStorage.setItem(key, JSON.stringify({ ...saved, audioDevice: gone }));
    }
  });
  await sleep(8000); // the browser part writes to disk a few seconds later
  await app.close();

  app = await launch(clip);
  const playing = await until("playback", async () => (await mpv(app.page, "time-pos")) > 3, 60);
  check("a local file plays for 3 seconds", playing, `time-pos ${await mpv(app.page, "time-pos")}`);
  check("picture", (await mpv(app.page, "width")) === 128, `${await mpv(app.page, "current-vo")} ${await mpv(app.page, "hwdec-current")}`);
  check("sound track selected", Number(await mpv(app.page, "aid")) > 0, `aid ${await mpv(app.page, "aid")} ao ${await mpv(app.page, "current-ao")} device ${await mpv(app.page, "audio-device")}`);
  check("a missing audio device is not kept", !String(await mpv(app.page, "audio-device")).includes("dead-beef"));
  const fellBack = "[player] audio device not connected, using the system default";
  check("the log says why another device is used", await until("the log line", () => read("player-log.txt").includes(fellBack), 20));
  check("not muted", (await mpv(app.page, "mute")) !== "yes" && Number(await mpv(app.page, "volume")) > 0, `volume ${await mpv(app.page, "volume")}`);
  check("subtitle track found", JSON.stringify(await mpv(app.page, "track-list")).includes("sub"));
  if (packed) {
    const from = String(await mpv(app.page, "sub-fonts-dir"));
    const there = fs.existsSync(from) ? fs.readdirSync(from).filter((f) => f.startsWith("thmanyah-")) : [];
    const font = String(await mpv(app.page, "sub-font"));
    check("subtitles have the Thmanyah font", there.length === 2 && /thmanyah/i.test(font), `${there.join(" ")} font ${font}`);
  }
  await sleep(1500);
  screenshot("2-playing");

  // Boost, on a processor pretending to be a graphics card: a real measurement
  // would take minutes there, so a slow one is put in place first.
  const ours = path.join(dir, "boost", "librife.dll");
  const name = await invoke(app.page, "boost_system").then((s) => (s?.gpus.length === 1 ? `${s.gpus[0].name} ${s.gpus[0].driver}` : "")).catch(() => null);
  if (name == null) {
    console.log("     this build has no boost_system: Boost is not tested");
  } else {
    fs.mkdirSync(data, { recursive: true });
    fs.writeFileSync(
      path.join(data, "calib.json"),
      JSON.stringify({ [`v4|4.6|full|0|-1|${name}`]: { gen720: 90, gen1080: 40, gen1080Uhd: 30, threads: 1, gpu: name } }),
    );
    const status = await invoke(app.page, "boost_install", { framegen: true, model: "4.6" }).catch((e) => ({ error: String(e) }));
    check("Boost's files download", status.runtime && status.rife && status.shaders, JSON.stringify(status));
    if (Number(build) >= 17 || fs.existsSync(ours)) {
      check("the plugin and the C++ runtime come with the installer", [ours, ...RUNTIME.map((f) => path.join(dir, "boost", f))].every((f) => fs.existsSync(f)));
      check("the plugin is the one that came with the app", fs.readFileSync(ours).equals(fs.readFileSync(path.join(data, "rife", "librife.dll"))));
      const windows = RUNTIME.map((f) => version(path.join(process.env.SystemRoot, "System32", f)));
      const lacks = RUNTIME.some((f, i) => windows[i] < version(path.join(dir, "boost", f)));
      check(
        `the C++ runtime comes from ${lacks ? "the app" : "Windows"}`,
        RUNTIME.every((f) => fs.existsSync(path.join(data, "vs", f)) === lacks),
        `Windows has ${windows.map((v) => (v < 0 ? "none" : `${Math.floor(v / 2 ** 48)}.${Math.floor(v / 2 ** 32) % 65536}.${Math.floor(v / 65536) % 65536}`)).join(", ")}`,
      );
    }
    check("VapourSynth loads inside the app", status.primed === true, status.primeError ?? "");
    await app.page.mouse.move(400, 300);
    await app.page.evaluate(() => document.querySelector('[aria-pressed][aria-label*="الفريمات"]')?.click());
    const vf = await until("the filter", async () => JSON.stringify(await mpv(app.page, "vf")).includes("harborfg"), 45);
    check("frame generation filter is in place", vf, JSON.stringify(await mpv(app.page, "vf")));
    // Far too slow for a processor: either frames arrive, or Boost notices that
    // none do and gives the picture back.
    const from = Number(await mpv(app.page, "time-pos"));
    const at = Date.now();
    const goesOn = await until("the picture to move", async () => Number(await mpv(app.page, "time-pos")) > from + 3, 60);
    const still = JSON.stringify(await mpv(app.page, "vf")).includes("harborfg");
    check("the video goes on with Boost", goesOn && (still || !fs.existsSync(ours)), `after ${Math.round((Date.now() - at) / 1000)} s, frame generation ${still ? "running" : "replaced by Smooth"}`);
    if (!still) console.log("::warning::This run does not show that frame generation works: the machine has no graphics card, so Smooth took over.");
    screenshot("3-boost");
    check("the app is still running", app.running());
    await sleep(2000);
    const log = read("boost-log.txt");
    for (const tag of ["[start]", "[pc]", "[settings]", "[video]", "[plan]"]) check(`boost-log.txt has ${tag}`, log.includes(tag), log.split("\n").find((l) => l.includes(tag)) ?? "");
    const sizes = log.split("\n").filter((l) => l.includes("[size]"));
    if (Number(build) >= 20 || sizes.length > 0) {
      const same = sizes.every((l) => /source (\d+x\d+), processing \1,.*untouched/.test(l));
      check("Boost works at the video's own size", sizes.length > 0 && same, sizes.join(" | ") || "no [size] line");
      const [w, h] = [await mpv(app.page, "video-out-params/w"), await mpv(app.page, "video-out-params/h")].map(Number);
      check("the picture comes out of Boost at the same size", w === Number(await mpv(app.page, "width")) && h === Number(await mpv(app.page, "height")), `${w}x${h}`);
    }
    check("logs name no files or user", !/clip\.mkv|Users\\\\?[a-z]/i.test(log + read("player-log.txt").split("[diag] Harbor started").pop()));
  }
  // As after an update: files of an earlier version, or none, where Boost keeps its own.
  if (name != null && fs.existsSync(ours)) {
    await app.close();
    const runtime = RUNTIME.map((f) => path.join(data, "vs", f));
    fs.writeFileSync(path.join(data, "rife", "librife.dll"), "an earlier plugin");
    fs.writeFileSync(runtime[0], "an earlier runtime");
    for (const f of runtime.slice(1)) fs.rmSync(f, { force: true });
    app = await launch(clip);
    await until("playback", async () => (await mpv(app.page, "time-pos")) > 3, 60);
    check("the runtime is put back before it is needed", runtime.every((f) => fs.readFileSync(f).equals(fs.readFileSync(path.join(dir, "boost", path.basename(f))))));
    // Boost was on: it comes back by itself, and a click here would switch it off.
    const again = await until("the filter", async () => JSON.stringify(await mpv(app.page, "vf")).includes("harborfg"), 45);
    const from = Number(await mpv(app.page, "time-pos"));
    const moves = await until("the picture to move", async () => Number(await mpv(app.page, "time-pos")) > from + 3, 60);
    check("after an update the plugin is ours", fs.readFileSync(ours).equals(fs.readFileSync(path.join(data, "rife", "librife.dll"))));
    check("after an update frame generation runs", again && moves && JSON.stringify(await mpv(app.page, "vf")).includes("harborfg"), JSON.stringify(await mpv(app.page, "vf")));
  }
  // The HTTP plugin cancels requests that are already over and drops the answer.
  const errors = app.errors.filter((e) => !/^The resource id \d+ is invalid/.test(e));
  check("no script errors", errors.length === 0, errors.join(" | "));
  await app.close();
} catch (e) {
  check("the test ran to the end", false, e.stack);
  screenshot("0-failure");
}
for (const f of ["boost-log.txt", "player-log.txt", "calib.json"]) if (read(f)) fs.writeFileSync(path.join(out, f), read(f));
fs.rmSync(path.join(out, "clip.mkv"), { force: true });
try {
  execFileSync("reg", ["delete", POLICY, "/v", "harbor.exe", "/f"]);
} catch {
  /* never set */
}
fs.writeFileSync(path.join(out, "result.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => !r.ok);
const text = results.map((r) => `${r.ok ? "ok" : "FAIL"} ${r.name}${r.detail ? `: ${r.detail}` : ""}`).join("\n");
if (process.env.GITHUB_ACTIONS) {
  const esc = text.replace(/%/g, "%25").replace(/\r?\n/g, "%0A");
  console.log(`::${bad.length ? "error" : "notice"} title=smoke::${esc}`);
}
process.exit(bad.length ? 1 : 0);
