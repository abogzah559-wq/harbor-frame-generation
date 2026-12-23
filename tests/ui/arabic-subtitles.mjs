// The player opens a file with English subtitles built in and shows Arabic by
// itself. mpv, the subtitle reader and both translators are stand-ins; the
// interface between them is the real one.
//
//   node tests/ui/arabic-subtitles.mjs [folder for screenshots]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { open } from "./harness.mjs";

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });

const ENGLISH = [
  "We leave at dawn.",
  "- Where is he?\\N- I don't know.",
  "[door creaks]",
  "I thought we would arrive before sunrise, but the road was longer than anyone had expected.",
  ...Array.from({ length: 140 }, (_, i) => `Line ${i}.`),
];
const ARABIC = {
  "We leave at dawn.": "سنرحل مع الفجـــر .",
  "Where is he?": "أين هو ?",
  "I don't know.": "لا أدري .",
  "I thought we would arrive before sunrise, but the road was longer than anyone had expected.":
    "ظننت أننا سنصل قبل شروق الشمس, لكن الطريق كان أطول مما توقعه أي أحد منا في تلك الليلة الطويلة الباردة",
};

/** Runs in the page: just enough of mpv for the player to believe in it. */
function startMpv({ args }) {
  const m = (window.__mpv = { pos: 0, paused: false, sid: 1, subs: window.__tracks });
  const prop = (name, data) => window.__uiEmit("mpv://event", { event: "property-change", name, data });
  m.tracks = () =>
    prop("track-list", [
      { type: "video", id: 1, selected: true },
      { type: "audio", id: 1, lang: "eng", selected: true, codec: "aac" },
      ...m.subs.map((s) => ({ ...s, type: "sub", selected: s.id === m.sid })),
    ]);
  m.set = (name, value) => {
    if (name === "sid") {
      m.sid = value === "no" ? null : Number(value);
      m.tracks();
    }
    if (name === "pause") prop("pause", (m.paused = value));
  };
  m.seek = (sec) => prop("time-pos", (m.pos = sec));
  setTimeout(() => {
    window.__uiEmit("mpv://event", { event: "file-loaded" });
    m.started = performance.now();
    prop("duration", 1440);
    m.tracks();
    setInterval(() => {
      if (m.paused) return;
      m.pos += 0.2;
      prop("time-pos", m.pos);
      // What mpv would say: the English line, when that track is selected.
      prop("sub-text", m.sid === 1 && m.pos % 4 > 1 ? "ENGLISH LINE" : "");
    }, 200);
  }, 200);
  void args;
}

const invoke = {
  mpv_probe: { available: true, binary: "libmpv", version: "0.40", error: null },
  mpv_start: startMpv,
  mpv_set_property: ({ name, value }) => window.__mpv?.set(name, value),
  mpv_command: ({ cmd }) => {
    if (cmd[0] === "seek") window.__mpv.seek(cmd[1]);
  },
  mpv_sub_add: ({ url, lang, title, select }) => {
    const m = window.__mpv;
    const id = m.subs.length + 1;
    m.subs.push({ id, lang, title, external: true, "external-filename": url, codec: "subrip" });
    if (select) m.sid = id;
    m.tracks();
  },
  subtitle_cache_read: ({ name }) => localStorage.getItem(`file:${name}`),
  subtitle_cache_write: ({ name, contents }) => {
    localStorage.setItem(`file:${name}`, contents);
    return `C:\\Users\\me\\AppData\\Local\\harbor\\ai-subs\\${name}`;
  },
  // A slow file: a line every 40 ms, from the position that was asked for.
  subtitle_stream_start: async ({ id, fromSec, untilSec }) => {
    const send = (m) => window.__uiEmit("subs://lines", { id, cues: [], upTo: null, done: null, error: null, ...m });
    window.__reading = id;
    void (async () => {
      const all = window.__english.map((text, i) => ({ start: 1 + i * 4, end: 4 + i * 4, text, style: "Default" }));
      for (const c of all.filter((c) => c.end >= fromSec && c.start < untilSec)) {
        await new Promise((r) => setTimeout(r, 40));
        if (window.__reading !== id) return;
        send({ cues: [c], upTo: c.start });
      }
      send({ done: "eof" });
    })();
  },
  subtitle_stream_stop: () => {
    window.__reading = null;
  },
};

// A failed check must not leave the browser and the server running.
const running = new Set();
process.on("uncaughtException", async (e) => {
  console.error(e);
  await Promise.allSettled([...running].map((a) => a.close()));
  process.exit(1);
});

async function play({ tracks, settings = {}, route, storage, width = 1920, height = 1080 }) {
  const app = await open({
    width,
    height,
    offline: true,
    settings: { playerVolumeHud: false, ...settings },
    storage,
    invoke,
    route: async (req) => {
      const mine = await route(req);
      if (mine) return mine;
      if (!/translate_a\/t/.test(req.url)) return null;
      await new Promise((r) => setTimeout(r, 250));
      const q = new URLSearchParams(req.body).getAll("q");
      return { status: 200, contentType: "application/json", body: JSON.stringify(q.map((t) => [ARABIC[t] ?? `سطر ${t.match(/\d+/)?.[0]}`, "en"])) };
    },
  });
  running.add(app);
  await app.page.waitForFunction(() => window.harbor?.navigate);
  await app.page.evaluate(([t, e]) => ((window.__tracks = t), (window.__english = e)), [tracks, ENGLISH]);
  // Every text the subtitle area ever shows.
  await app.page.evaluate(() => {
    window.__shown = [];
    new MutationObserver(() => {
      const text = document.querySelector("[data-subtitle]")?.innerText.trim();
      if (text && window.__shown.at(-1)?.text !== text) window.__shown.push({ text, at: performance.now() - (window.__mpv?.started ?? 0), pos: window.__mpv?.pos });
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await app.page.waitForTimeout(1500);
  await app.emit("harbor:open-file", "C:\\Films\\Harbor.S01E02.mkv");
  await app.page.waitForFunction(() => window.__mpv?.started, null, { timeout: 15_000 });
  const shown = () => app.page.evaluate(() => window.__shown);
  const shot = (name) => (shots ? app.page.screenshot({ path: join(shots, `${name}.png`) }) : null);
  return { ...app, shown, shot };
}

const builtIn = (more) => [{ id: 1, lang: "eng", codec: "subrip", default: true, ...more }];
const badge = (page) => page.evaluate(() => document.querySelector('[role="status"]')?.innerText.trim() ?? null);

// 1. No key: Google alone.
{
  const app = await play({ tracks: builtIn(), route: async () => null });
  await app.page.waitForFunction(() => window.__shown.length > 0, null, { timeout: 8000 });
  await app.shot("1-first-line");
  const [first] = await app.shown();
  assert.equal(first.text, "سنرحل مع الفجر.");
  assert.ok(first.at < 3000, `first line after ${Math.round(first.at)} ms`);
  console.log(`first Arabic line ${Math.round(first.at)} ms after the file opened`);
  await app.page.waitForFunction(() => window.__shown.length > 1, null, { timeout: 8000 });
  await app.shot("2-two-speakers");
  await app.page.evaluate(() => window.__mpv.seek(13.2));
  await app.page.waitForFunction(() => window.__shown.length > 2, null, { timeout: 8000 });
  await app.shot("3-long-line");
  const texts = (await app.shown()).map((s) => s.text);
  assert.equal(texts[1], "- أين هو؟\n- لا أدري.");
  assert.equal(texts[2].split("\n").length, 2);
  const box = await app.page.evaluate(() => {
    const el = document.querySelector("[data-subtitle]");
    const lines = [...el.querySelectorAll("[dir=rtl]")].map((l) => l.getBoundingClientRect());
    return { width: lines[0].width, heights: lines.map((l) => l.height), view: innerWidth };
  });
  assert.ok(box.width <= box.view * 0.81, "a long line stays inside the picture");
  await app.page.evaluate(() => window.__mpv.seek(400));
  await app.page.waitForTimeout(2600);
  assert.match((await app.shown()).at(-1).text, /^سطر 9\d$/);
  const track = await app.page.evaluate(() => window.__mpv.subs.at(-1));
  assert.deepEqual([track.lang, track.title], ["ar", "العربية (Google)"]);
  assert.ok(!(await app.shown()).some((s) => /[a-z]/i.test(s.text)), "no English at any moment");
  assert.match(await badge(app.page), /ترجمة عربية · Google/);
  // the viewer's own choice wins
  await app.page.evaluate(() => window.__mpv.set("sid", 1));
  await app.page.waitForFunction(() => window.__shown.at(-1).text === "ENGLISH LINE", null, { timeout: 6000 });
  assert.equal(await badge(app.page), null);
  assert.deepEqual(app.errors.filter((e) => e.startsWith("pageerror")), []);
  await app.close();
}

// 2. A key that is refused: Google goes on and the reason is shown.
{
  const seen = [];
  const app = await play({
    tracks: builtIn({ codec: "ass" }),
    settings: { geminiKey: "test-key" },
    route: async (req) => {
      if (!req.url.includes("generativelanguage")) return null;
      seen.push(req.url);
      return { status: 400, contentType: "application/json", body: JSON.stringify({ error: { message: "API key not valid. Please pass a valid API key." } }) };
    },
  });
  await app.page.waitForFunction(() => /مفتاح Gemini مرفوض/.test(document.querySelector('[role="status"]')?.innerText ?? ""), null, { timeout: 20_000 });
  await app.shot("4-key-refused");
  assert.equal(seen.length, 1);
  assert.ok(!(await app.shown()).some((s) => /[a-z]/i.test(s.text)));
  const visible = (await app.calls("mpv_set_property")).filter((c) => c.args.name === "sub-visibility" && c.args.value === true);
  assert.equal(visible.length, 0, "mpv never draws the built-in ASS subtitle");
  await app.close();
}

// 3. Gemini works: its lines replace Google's, and the menu says what it used.
{
  const app = await play({
    tracks: builtIn(),
    settings: { geminiKey: "test-key" },
    route: async (req) => {
      if (!req.url.includes("generativelanguage")) return null;
      const json = (o) => ({ status: 200, contentType: "application/json", body: JSON.stringify(o) });
      if (req.method === "GET") return json({ models: [{ name: "models/gemini-9-flash-lite", supportedGenerationMethods: ["generateContent"] }] });
      const lines = JSON.parse(req.body).contents[0].parts[0].text.split("\n").filter((l) => /^\d+\|/.test(l));
      const l = lines.map((x) => `${x.split("|")[0]}|جمناي ${x.split("|")[0]}`);
      return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ l }) }] } }], usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 800, totalTokenCount: 2000 } });
    },
  });
  await app.page.waitForFunction(() => /جمناي/.test(window.__shown.at(-1)?.text ?? ""), null, { timeout: 25_000 });
  await app.page.mouse.move(900, 500);
  await app.page.waitForTimeout(600);
  await app.shot("5-gemini");
  await app.page.evaluate(() => document.querySelector('[aria-label="الترجمات"], [aria-label="Subtitles"]').click());
  await app.page.waitForTimeout(700);
  await app.shot("6-menu");
  await app.page.getByText("استهلاك هذه الحلقة من Gemini: 2,000 توكن").waitFor({ timeout: 3000 });
  await app.close();
}

// 4. Picture subtitles: shown as they are, with the reason.
{
  const app = await play({ tracks: builtIn({ codec: "hdmv_pgs_subtitle" }), route: async () => null });
  await app.page.waitForFunction(() => /صور/.test(document.querySelector('[role="status"]')?.innerText ?? ""), null, { timeout: 25_000 });
  await app.page.waitForFunction(() => window.__mpv.sid === 1);
  await app.shot("7-pictures");
  await app.close();
}

// 5. An Arabic subtitle in the file: used as it is, nothing is sent.
{
  const asked = [];
  const app = await play({
    tracks: [...builtIn(), { id: 2, lang: "ara", codec: "subrip" }],
    route: async (req) => (/translate_a|generativelanguage/.test(req.url) && asked.push(req.url), null),
  });
  await app.page.waitForFunction(() => window.__mpv.sid === 2, null, { timeout: 5000 });
  await app.page.waitForTimeout(1500);
  assert.equal(await app.page.evaluate(() => window.__mpv.sid), 2);
  assert.equal(asked.filter((u) => u.includes("translate_a/t")).length, 0);
  await app.close();
}
console.log("arabic-subtitles: ok");
