// Presses each of Harbor's keyboard shortcuts with its default key and checks
// that something of its own happens.
//
//   node tests/ui/shortcuts.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { episode, player } from "./player.mjs";

const source = readFileSync(fileURLToPath(new URL("../../src/lib/hotkeys.ts", import.meta.url)), "utf8");
const HOTKEYS = Object.fromEntries([...source.matchAll(/\{ id: "(\w+)", scope: "(\w+)".*?defaultBinding: "(.+?)" \}/g)].map(([, id, , key]) => [id, key]));
assert.equal(Object.keys(HOTKEYS).length, 43);

/** The name Playwright gives a key. */
const keyName = (binding) =>
  binding.replace("ctrl+", "Control+").replace("shift+<", "Shift+Comma").replace("shift+>", "Shift+Period").replace(/^(.*\+)?=$/, "$1Equal").replace(/^(.*\+)?-$/, "$1Minus");

const { play, close } = await player();
let failed = 0;
const done = new Set();
const failures = [];

const state = (app) =>
  app.page.evaluate(() => ({
    n: window.__uiCalls.length,
    text: document.body.innerText,
    html: document.body.innerHTML.length,
    pos: window.__mpv?.pos,
    focus: document.activeElement?.tagName,
    zoom: document.documentElement.style.zoom || getComputedStyle(document.documentElement).fontSize,
  }));

/** Press and collect what followed. */
async function press(app, id) {
  const before = await state(app);
  await app.page.keyboard.press(keyName(HOTKEYS[id]));
  await app.page.waitForTimeout(500);
  const after = await state(app);
  const calls = await app.page.evaluate((n) => window.__uiCalls.slice(n).map((c) => (c.cmd === "mpv_set_property" ? `${c.args.name}=${c.args.value}` : c.cmd === "mpv_command" ? c.args.cmd.join(" ") : `${c.cmd} ${JSON.stringify(c.args)}`)), before.n);
  return { before, after, calls, sent: (rx) => calls.some((c) => rx.test(c)), said: (rx) => rx.test(after.text) && !rx.test(before.text) };
}
async function expectKeys(app, rows) {
  for (const [id, test] of Object.entries(rows)) {
    const r = await press(app, id);
    done.add(id);
    let ok = false;
    try {
      ok = test(r);
    } catch {}
    if (!ok) {
      failed++;
      failures.push(`FAIL ${id} (${HOTKEYS[id]}): ${JSON.stringify({ calls: r.calls.filter((c) => !/geometry|time-pos/.test(c)).slice(0, 6), text: r.after.text.slice(0, 200) })}`);
    }
  }
}
const seekTo = (r) => Number(r.calls.find((c) => c.startsWith("seek "))?.split(" ")[1]);
const near = (a, b) => Math.abs(a - b) < 1.5;

const middle = { ...episode, episode: { season: 1, episode: 3, name: "الحلقة 3" } };
const app = await play({ playerAnime4k: true, playerAnime4kAnimeOnly: false, playerAnime4kFolder: "C:\\shaders" }, { src: middle, world: { at: 300 }, wait: 3000 });
await expectKeys(app, {
  playerPlayPause: (r) => r.sent(/^pause=true$/),
  playerSeekBack10: (r) => near(seekTo(r), r.before.pos - 10),
  playerSeekForward10: (r) => near(seekTo(r), r.before.pos + 10),
  playerSeekBack30: (r) => near(seekTo(r), r.before.pos - 30),
  playerSeekForward30: (r) => near(seekTo(r), r.before.pos + 30),
  playerFrameBack: (r) => r.sent(/^frame-back-step/),
  playerFrameForward: (r) => r.sent(/^frame-step/),
  playerStart: (r) => seekTo(r) === 0,
  playerEnd: (r) => near(seekTo(r), 1439.5),
  playerVolumeDown: (r) => r.sent(/^volume=/),
  playerVolumeUp: (r) => r.sent(/^volume=/),
  playerMute: (r) => r.sent(/^mute=true$/),
  playerFullscreen: (r) => r.sent(/fullscreen/i),
  playerCrop: (r) => r.sent(/^panscan=1$/),
  playerPanscanUp: (r) => r.sent(/^video-zoom=0\.\d+/),
  playerPanscanDown: (r) => r.sent(/^video-zoom=/),
  playerAnime4kOff: (r) => r.sent(/^glsl-shaders=$/),
  playerAnime4kOn: (r) => r.sent(/^glsl-shaders=.+/),
  playerAnime4kToggle: (r) => r.sent(/^glsl-shaders=$/),
  playerSubtitleCycle: (r) => r.sent(/^sid=/),
  playerSubtitleCycleAlt: (r) => r.sent(/^sid=/),
  playerSubDelayDown: (r) => r.sent(/^sub-delay=-0\.1$/),
  playerSubDelayUp: (r) => r.sent(/^sub-delay=0/),
  playerSpeedDown: (r) => r.sent(/^speed=0\.75$/),
  playerSpeedUp: (r) => r.sent(/^speed=1/),
  playerStats: (r) => r.after.html - r.before.html > 300,
  playerSleep: (r) => r.after.text !== r.before.text,
  playerScreenshot: (r) => r.calls.length > 0,
  playerGifRecord: (r) => r.calls.length > 0 || r.after.text !== r.before.text,
});
await app.page.keyboard.press("o");
await expectKeys(app, {
  playerClipRecord: (r) => r.calls.length > 0 || r.after.text !== r.before.text,
});
await app.page.keyboard.press("Escape");
await app.close();

// Panels and what leaves the video: each in a player of its own.
const topView = (r) => r.after.text !== r.before.text;
for (const [id, test] of Object.entries({
  playerStreamSwitcher: (r) => topView(r) && r.after.html > r.before.html,
  playerEpisodePanel: (r) => topView(r) && r.after.html > r.before.html,
  playerPip: (r) => r.sent(/plugin:window\|set_(size|always_on_top)|pip/i),
  playerNextEpisode: (r) => r.sent(/^stop|mpv_stop/) || /4/.test(r.after.text.replace(r.before.text, "")),
  playerPrevEpisode: (r) => r.sent(/^stop|mpv_stop/) || /2/.test(r.after.text.replace(r.before.text, "")),
  playerClose: (r) => r.said(/مغادرة|الخروج|تطلع|توقف/) || r.sent(/mpv_stop|fullscreen/),
})) {
  const one = await play({}, { src: middle, world: { at: 300 }, wait: 3000 });
  await expectKeys(one, { [id]: test });
  await one.close();
}

// Live channels.
const channel = (n) => ({
  meta: { id: `iptv:list::${n}`, type: "tv", name: `قناة ${n}` },
  url: `http://127.0.0.1:1/live/${n}.ts`,
  title: `قناة ${n}`,
  notWebReady: true,
  isLive: true,
});
const live = await play(
  { iptvPlaylists: [{ id: "list", name: "قائمتي", url: "http://127.0.0.1:1/list.m3u" }] },
  { src: channel(1), wait: 1500 },
);
await live.show({ kind: "player", src: channel(2) });
await live.page.waitForTimeout(1500);
await expectKeys(live, {
  playerPrevChannel: (r) => r.calls.some((c) => c.includes("/live/1.ts")),
  playerDvr: topView,
});
await live.page.keyboard.press("Escape");
await live.page.waitForTimeout(300);
await expectKeys(live, {
  playerTvGuide: (r) => r.sent(/list\.m3u/) && r.after.focus === "INPUT",
});
await live.close();

// Outside the player.
const outside = await play({}, { src: middle });
await outside.show({ kind: "home" });
await outside.page.waitForTimeout(800);
await expectKeys(outside, {
  globalUiScaleUp: (r) => r.sent(/zoom/i),
  globalUiScaleDown: (r) => r.sent(/zoom/i),
});
await press(outside, "globalUiScaleUp");
await expectKeys(outside, {
  globalUiScaleReset: (r) => r.sent(/zoom.*[:=]1\b/i),
  globalSearchFocus: (r) => r.after.focus === "INPUT",
});
await outside.close();
console.log(failures.splice(0).join("\n"));
await close();
const missing = Object.keys(HOTKEYS).filter((id) => !done.has(id));
if (missing.length) failed += missing.length, console.log("not pressed:", missing.join(", "));
console.log(`${done.size} of 43 pressed, ${failed} failed`);
process.exit(failed ? 1 : 0);
