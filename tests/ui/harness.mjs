// Runs Harbor's interface in Chromium with a stand-in for the Tauri side, so
// screens can be tested and photographed without a Windows build.
//
//   import { open } from "./harness.mjs";
//   const app = await open({ width: 1920, height: 1080, settings: { uiScale: 1 } });
//   await app.goto("settings"); await app.page.screenshot({ path: "x.png" }); await app.close();
//
// Needs Playwright with its Chromium, installed globally or in the project
// (npm i -g playwright && playwright install chromium); it is not a dependency.
//
// Serves dist/ (run `pnpm build` first) or HARBOR_UI_URL when set. Every
// network answer is kept in HARBOR_UI_CACHE (default: ~/.cache/harbor-ui), so a
// second run is fast and shows the same data.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { showFrame } from "./show-frame.mjs";

const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CACHE = process.env.HARBOR_UI_CACHE || join(homedir(), ".cache", "harbor-ui");
const WINDOWS_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";

/** Marks saved settings as written by this version, so that loading them does
 *  not bring them up to date from an older one first. */
export const CURRENT = Object.fromEntries(
  [...readFileSync(join(ROOT, "src/lib/settings/load.ts"), "utf8").match(/const DONE[^{]*\{([^}]*)\}/)[1].matchAll(/(_\w+): true/g)].map((m) => [m[1], true]),
);

const freePort = () =>
  new Promise((ok, no) => {
    const s = createServer();
    s.once("error", no);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

/** Serve the built interface. Returns { url, stop }. */
export async function serve() {
  if (process.env.HARBOR_UI_URL) return { url: process.env.HARBOR_UI_URL, stop() {} };
  if (!existsSync(join(ROOT, "dist", "index.html"))) throw new Error("dist/ is missing: run `pnpm build` first");
  const port = await freePort();
  const child = spawn(process.execPath, [join(ROOT, "node_modules/vite/bin/vite.js"), "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"], {
    cwd: ROOT,
    stdio: "ignore",
  });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100; i++) {
    if (await fetch(url).then((r) => r.ok, () => false)) return { url, stop: () => child.kill() };
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill();
  throw new Error("vite preview did not start");
}

/** One network answer: from the disk cache, else from the network. */
export async function cachedFetch({ url, method = "GET", headers = {}, body }, opts = {}) {
  // a part of a file is not the file
  const range = headers.range ?? headers.Range ?? "";
  const key = createHash("sha1").update(`${method} ${url} ${body ?? ""}${range}`).digest("hex");
  const file = join(CACHE, key.slice(0, 2), key);
  if (!opts.fresh) {
    try {
      const meta = JSON.parse(await readFile(`${file}.json`, "utf8"));
      return { ...meta, body: await readFile(file) };
    } catch {}
  }
  if (opts.offline) return { status: 504, contentType: "text/plain", body: Buffer.from("offline") };
  try {
    const clean = Object.fromEntries(Object.entries(headers).filter(([k]) => !/^(host|origin|referer|content-length|accept-encoding|sec-|connection)/i.test(k)));
    const res = await fetch(url, { method, headers: clean, body: method === "GET" || method === "HEAD" ? undefined : body, signal: AbortSignal.timeout(opts.timeout ?? 20_000) });
    const out = { status: res.status, contentType: res.headers.get("content-type") ?? "application/octet-stream", body: Buffer.from(await res.arrayBuffer()) };
    if (res.status < 500 && res.status !== 429) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, out.body);
      await writeFile(`${file}.json`, JSON.stringify({ status: out.status, contentType: out.contentType, url }));
    }
    return out;
  } catch (e) {
    return { status: 599, contentType: "text/plain", body: Buffer.from(String(e)) };
  }
}

/** Installed before any app code: the commands the interface expects from Rust.
 *  Tests add or replace commands with `invoke: { name: value | "js source of (args) => …" }`. */
function tauriStandIn({ overrides }) {
  const listeners = new Map();
  let nextId = 1;
  const callbacks = new Map();
  const calls = [];
  const win = { label: "main" };
  const own = {};
  for (const [name, v] of Object.entries(overrides)) {
    own[name] = v && typeof v === "object" && "__fn" in v ? (0, eval)(`(${v.__fn})`) : () => v;
  }
  const streams = new Map();
  const base = {
    harbor_fetch: async ({ args }) => {
      const r = await window.__uiFetch({ url: args.url, method: args.method, headers: args.headers, body: args.body });
      if (r.status === 599) throw new Error(r.text);
      return { status: r.status, ok: r.status >= 200 && r.status < 300, body: r.text, contentType: r.contentType };
    },
    "plugin:http|fetch": async ({ clientConfig: c }) => {
      const rid = nextId++;
      const headers = Object.fromEntries(c.headers ?? []);
      const body = c.data ? new TextDecoder().decode(new Uint8Array(c.data)) : undefined;
      streams.set(rid, window.__uiFetch({ url: c.url, method: c.method, headers, body, binary: true }).then((r) => ({ ...r, url: c.url })));
      return rid;
    },
    "plugin:http|fetch_send": async ({ rid }) => {
      const r = await streams.get(rid);
      if (r.status === 599) throw new Error("network");
      return { status: r.status, statusText: "", url: r.url, headers: [["content-type", r.contentType]], rid };
    },
    "plugin:http|fetch_read_body": async ({ rid }) => {
      const r = await streams.get(rid);
      if (!r || r.sent) return [1];
      r.sent = true;
      return [...Uint8Array.from(atob(r.base64), (ch) => ch.charCodeAt(0)), 0];
    },
    "plugin:window|is_fullscreen": () => true,
    "plugin:window|is_maximized": () => true,
    "plugin:window|is_visible": () => true,
    "plugin:window|is_focused": () => true,
    "plugin:window|is_minimized": () => false,
    "plugin:window|scale_factor": () => window.devicePixelRatio,
    "plugin:window|inner_size": () => ({ width: innerWidth, height: innerHeight }),
    "plugin:window|outer_size": () => ({ width: innerWidth, height: innerHeight }),
    "plugin:window|inner_position": () => ({ x: 0, y: 0 }),
    "plugin:window|outer_position": () => ({ x: 0, y: 0 }),
    "plugin:window|current_monitor": () => ({ name: "1", size: { width: innerWidth, height: innerHeight }, position: { x: 0, y: 0 }, scaleFactor: 1 }),
    "plugin:event|listen": ({ event, handler }) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(handler);
      return handler;
    },
    "plugin:event|unlisten": ({ event, eventId }) => void listeners.get(event)?.delete(eventId),
    "plugin:event|emit": ({ event, payload }) => emit(event, payload),
    "plugin:app|version": () => "0.9.87",
    "plugin:path|resolve_directory": ({ path }) => ["C:\\Users\\me\\AppData\\Local\\harbor", path].filter(Boolean).join("\\"),
    "plugin:path|join": ({ paths }) => paths.join("\\"),
    boost_status: () => ({ supported: true, runtime: true, rife: true, models: ["4.6"], shaders: true, primed: true, primeError: null }),
    mpv_audio_devices: () => [
      { name: "auto", description: "Autoselect device" },
      { name: "wasapi/{speakers}", description: "Speakers (Realtek(R) Audio)" },
    ],
    settings_read: () => null,
    dvr_list: () => [],
    cast_discover: () => [],
    harbor_scan_folder: () => [],
    mpv_get_property: () => null,
  };
  function emit(event, payload) {
    for (const id of listeners.get(event) ?? []) callbacks.get(id)?.({ event, id, payload });
  }
  window.__uiEmit = emit;
  window.__uiCalls = calls;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: (event, id) => listeners.get(event)?.delete(id) };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: win, currentWebview: { windowLabel: "main", label: "main" } },
    plugins: {},
    convertFileSrc: (p, protocol = "asset") => (protocol === "asset" ? p : `http://${protocol}.localhost/${p}`),
    transformCallback: (cb, once) => {
      const id = nextId++;
      callbacks.set(id, (v) => {
        if (once) callbacks.delete(id);
        return cb?.(v);
      });
      return id;
    },
    unregisterCallback: (id) => callbacks.delete(id),
    invoke: async (cmd, args = {}) => {
      if (calls.length < 5000) calls.push({ cmd, args, at: performance.now() });
      const fn = own[cmd] ?? base[cmd];
      return fn ? await fn(args) : null;
    },
  };
}

const fnSource = (v) => (typeof v === "function" ? { __fn: v.toString() } : v);

/** What src-tauri/src/fonts.rs serves. Null without the packed font: it is not in the repository. */
function shippedFont(weight) {
  const file = new URL("../../src-tauri/fonts/thmanyah.pak", import.meta.url);
  if (!existsSync(file)) return null;
  const pack = readFileSync(file);
  const body = 5 + pack[4] * 10;
  for (let i = 5, at = body; i < body; i += 10) {
    const size = pack.readUInt32LE(i + 6);
    if (pack.readUInt16LE(i) === weight) return inflateSync(pack.subarray(at, at + size));
    at += size;
  }
  return null;
}

/**
 * Open the app. Options:
 *   width, height, scale   window size and device pixel ratio
 *   settings               saved settings (merged over a finished onboarding)
 *   storage                extra localStorage entries { key: string }
 *   invoke                 Tauri commands: value, or a function run in the page
 *   context                more for the browser's context
 *   through                (request) => true: it goes to the network (see slow-line.mjs)
 *   route                  async (request) => ({ status, contentType, body } | null): answers before cache and network
 *   offline                never use the network, only the cache
 *   query                  URL query, e.g. "?pip=1"
 *   steady                 true: Math.random gives the same numbers in every run
 *   zoom                   the app's "interface size" (webview zoom), e.g. 1.15
 */
export async function open(o = {}) {
  const server = o.server ?? (await serve());
  const browser = o.browser ?? (await chromium.launch());
  const context = await browser.newContext({
    // Webview zoom shows fewer CSS pixels, each one larger.
    viewport: { width: Math.round((o.width ?? 1920) / (o.zoom ?? 1)), height: Math.round((o.height ?? 1080) / (o.zoom ?? 1)) },
    deviceScaleFactor: (o.scale ?? 1) * (o.zoom ?? 1),
    userAgent: WINDOWS_UA,
    locale: "ar-SA",
    reducedMotion: o.reducedMotion ? "reduce" : "no-preference",
    ...o.context,
  });
  const answer = async (req) => (await o.route?.(req)) ?? cachedFetch(req, { offline: o.offline });
  await context.exposeFunction("__uiFetch", async (req) => {
    const r = await answer(req);
    const body = Buffer.from(r.body ?? "");
    return { status: r.status ?? 200, contentType: r.contentType ?? "application/json", ...(req.binary ? { base64: body.toString("base64"), text: "" } : { text: body.toString("utf8") }) };
  });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, async (route) => {
    const r = route.request();
    if (new URL(r.url()).hostname === "harborfont.localhost") {
      const font = shippedFont(Number(r.url().match(/(\d+)\.otf$/)?.[1]));
      return route.fulfill(font ? { contentType: "font/otf", body: font, headers: { "access-control-allow-origin": "*" } } : { status: 404 });
    }
    const asked = { url: r.url(), method: r.method(), headers: r.headers(), body: r.postData() ?? undefined, resource: r.resourceType() };
    // Pictures that src-tauri/src/http_fetch.rs fetches for the page: like every
    // question of the Rust side, they are none of the webview's own resources.
    const at = new URL(r.url());
    if (at.hostname === "harborpic.localhost") {
      if (at.searchParams.has("stop")) return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } });
      const most = at.searchParams.get("n");
      Object.assign(asked, { url: at.searchParams.get("u"), headers: most ? { range: `bytes=0-${most - 1}` } : {}, resource: undefined });
    }
    else if (o.through?.(asked)) return route.continue().catch(() => {});
    const res = await answer(asked);
    if (res.status === 599) return route.abort().catch(() => {});
    await route
      .fulfill({ status: res.status ?? 200, contentType: res.contentType, body: Buffer.from(res.body ?? ""), headers: { "access-control-allow-origin": "*" } })
      .catch(() => {});
  });
  const storage = {
    "harbor.onboarding": JSON.stringify({ onboarded: true, nudges: {} }),
    ...(o.settings ? { "harbor.settings": JSON.stringify(o.settings) } : {}),
    ...(o.storage ?? {}),
  };
  await context.addInitScript(
    ([entries]) => {
      if (sessionStorage.getItem("__seeded")) return;
      sessionStorage.setItem("__seeded", "1");
      for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    },
    [storage],
  );
  const overrides = Object.fromEntries(Object.entries(o.invoke ?? {}).map(([k, v]) => [k, fnSource(v)]));
  await context.addInitScript(tauriStandIn, { overrides });
  if (o.steady) {
    await context.addInitScript(() => {
      let n = 1;
      Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647;
    });
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));
  await page.goto(server.url + (o.query ?? ""), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.getElementById("root")?.childElementCount > 0);
  return {
    page,
    context,
    browser,
    server,
    errors,
    /** Commands the interface sent to Rust so far. */
    calls: (name) => page.evaluate((n) => window.__uiCalls.filter((c) => !n || c.cmd === n), name),
    emit: (event, payload) => page.evaluate(([e, p]) => window.__uiEmit(e, p), [event, payload]),
    /** Switch the main view: "home", "settings", "library", … */
    goto: async (view) => {
      await page.waitForFunction(() => window.harbor?.navigate, null, { timeout: 15_000 });
      await page.evaluate((v) => window.harbor.navigate(v), view);
      await page.waitForTimeout(400);
    },
    /** Open any screen with what it needs, e.g. { kind: "meta", meta }. */
    show: (frame) => page.evaluate(showFrame, frame),
    close: async () => {
      await context.close();
      if (!o.browser) await browser.close();
      if (!o.server) server.stop();
    },
  };
}
