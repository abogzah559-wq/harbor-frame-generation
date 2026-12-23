// The player over a stand-in mpv, for tests: it answers, moves on, and keeps what
// it was told.
//
//   const { play, close } = await player();
//   const app = await play({ subFontSize: 48 }, { src: episode });
//   (await app.told()).props["sub-scale"]
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fakeNetwork } from "./fake-network.mjs";
import { CURRENT, open, serve } from "./harness.mjs";
import { film, show, titles } from "./titles.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");

export const movie = { meta: film, imdbId: "tt9001001", url: "C:\\Films\\Movie.1.2024.mkv", title: film.name, notWebReady: true };
export const anime = { ...movie, meta: { ...film, genres: ["Anime"] } };
export const episode = {
  meta: show,
  imdbId: "tt9002001",
  url: "C:\\Series\\Show.S01E01.mkv",
  title: "الحلقة 1",
  subtitle: `${show.name} · S1:E1`,
  notWebReady: true,
  episode: { season: 1, episode: 1, name: "الحلقة 1" },
};

export const AUDIO = [
  { id: 1, lang: "jpn", codec: "flac", selected: true },
  { id: 2, lang: "eng", codec: "ac3" },
  { id: 3, lang: "eng", title: "Director Commentary", codec: "aac" },
];
export const SUBS = [
  { id: 1, lang: "eng", title: "English", codec: "subrip" },
  { id: 2, lang: "ara", title: "Arabic", codec: "subrip" },
  { id: 3, lang: "fre", title: "French", codec: "subrip" },
];

/** Runs in the page: an mpv that answers, moves on and says what it plays. */
function startMpv(sent) {
  const w = window.__world;
  const prop = (name, data) => window.__uiEmit("mpv://event", { event: "property-change", name, data });
  const m = (window.__mpv = { pos: w.at ?? 30, paused: false, aid: 1, sid: null, shaders: (sent.args ?? sent).anime4kShaders ?? [] });
  const tracks = () =>
    prop("track-list", [
      { type: "video", id: 1, selected: true },
      ...w.audio.map((t) => ({ ...t, type: "audio", selected: t.id === m.aid })),
      ...w.subs.map((t) => ({ ...t, type: "sub", selected: t.id === m.sid })),
    ]);
  m.set = (name, value) => {
    if (name === "aid") m.aid = Number(value);
    if (name === "sid") m.sid = value === "no" ? null : Number(value);
    if (name === "aid" || name === "sid") tracks();
    if (name === "pause") prop("pause", (m.paused = value));
    if (name === "volume") prop("volume", value);
    if (name === "glsl-shaders") m.shaders = value;
  };
  m.seek = (sec) => prop("time-pos", (m.pos = sec));
  setTimeout(() => {
    window.__uiEmit("mpv://event", { event: "file-loaded" });
    prop("duration", w.duration ?? 1440);
    prop("chapter-list", w.chapters ?? []);
    prop("dwidth", 1920);
    prop("dheight", 1080);
    tracks();
    m.ready = true;
    setInterval(() => {
      if (m.paused) return;
      m.pos += 0.2;
      prop("time-pos", m.pos);
      prop("sub-text", "سطر أول\nسطر ثاني");
    }, 200);
  }, 150);
}

const invoke = {
  mpv_probe: { available: true, binary: "libmpv", version: "0.40", error: null },
  mpv_start: startMpv,
  mpv_get_property: ({ name }) => (name === "glsl-shaders" ? [window.__mpv?.shaders].flat().join(";") : null),
  mpv_set_property: ({ name, value }) => window.__mpv?.set(name, value),
  mpv_command: ({ cmd }) => {
    if (cmd[0] === "seek") window.__mpv.seek(cmd[1]);
  },
};

export async function player() {
  const server = await serve();
  const browser = await chromium.launch();

  /** Open the player and give back everything mpv was told. */
  async function play(settings, { src = movie, world = {}, storage, wait = 1500, invoke: more } = {}) {
    const net = fakeNetwork();
    net.extra = titles;
    const app = await open({
      server,
      browser,
      width: 1600,
      height: 900,
      steady: true,
      route: net.route,
      invoke: { ...invoke, ...more },
      storage: { ...net.signedIn, ...storage },
      settings: { ...CURRENT, tmdbKey: "test", contentAdvisoryToast: false, ...settings },
    });
    try {
      await app.page.waitForFunction(() => window.harbor?.navigate);
      await app.page.evaluate((w) => (window.__world = w), { audio: AUDIO, subs: SUBS, ...world });
      await app.page.waitForTimeout(400);
      assert.ok(await app.show({ kind: "player", src }));
      await app.page.waitForFunction(() => window.__mpv?.ready, null, { timeout: 15_000 });
      await app.page.waitForTimeout(wait);
    } catch (e) {
      await app.close();
      throw e;
    }
    app.told = async () => {
      const calls = await app.calls();
      const props = {};
      for (const c of calls) if (c.cmd === "mpv_set_property") props[c.args.name] = c.args.value;
      const starts = calls.filter((c) => c.cmd === "mpv_start");
      return {
        props,
        start: starts.at(-1).args.args ?? starts.at(-1).args,
        commands: calls.filter((c) => c.cmd === "mpv_command").map((c) => c.args.cmd.join(" ")),
        files: calls.filter((c) => c.cmd === "plugin:fs|write_text_file"),
        calls,
      };
    };
    return app;
  }

  const close = async () => {
    await browser.close();
    server.stop();
  };
  return { play, close };
}
