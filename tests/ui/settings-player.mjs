// What each player setting changes: the options mpv starts with, the properties
// and commands it is sent, or what the player draws. mpv itself is a stand-in,
// so this proves that a choice arrives, not how the picture looks.
//
//   node tests/ui/settings-player.mjs [only scenarios whose name contains this]
import assert from "node:assert/strict";
import { anime, AUDIO, episode, movie, player, SUBS } from "./player.mjs";

const only = process.argv[2] ?? "";

const { play, close } = await player();
let failed = 0;
let passed = 0;

const scenarios = [];
const scenario = (name, run) => scenarios.push({ name, run });

/** Settings that only need to be sent: { key: [value, what must be true] }, all
 *  in one player. Each check has to fail for a player with the defaults. */
function sent(name, rows, options) {
  scenario(name, async (check) => {
    const changed = await play(Object.fromEntries(Object.entries(rows).map(([k, [v]]) => [k, v])), options);
    const plain = await play({}, options);
    const [now, before] = [await changed.told(), await plain.told()];
    await Promise.all([changed.close(), plain.close()]);
    for (const [key, [, test, defaultToo]] of Object.entries(rows)) {
      check(key, () => {
        assert.ok(test(now), `not sent: ${test}`);
        if (!defaultToo) assert.ok(!test(before), `the default sends the same: ${test}`);
      });
    }
  });
}

const line = (text) => (r) => (r.start.extraOptions ?? "").split("\n").includes(text);

sent("picture options at start", {
  mpvQuality: ["quality", line("scale=ewa_lanczossharp")],
  mpvHwdec: ["off", line("hwdec=no")],
  mpvBufferBoost: [true, line("demuxer-max-bytes=1024MiB")],
  mpvDownmixStereo: [true, line("audio-channels=stereo")],
  playerDisplayPanel: ["lcd", line("target-contrast=1000")],
  playerD3d11Flip: [false, (r) => r.start.d3d11Flip === false],
  playerMpvEmbed: [false, (r) => r.start.embed === false],
  mpvExtraOptions: ["deband-iterations=3", (r) => (r.start.extraOptions ?? "").endsWith("deband-iterations=3")],
  mpvTweaks: [{ saturation: "12", sharpen: "0.8" }, (r) => line("saturation=12")(r) && r.commands.some((c) => /^change-list glsl-shaders append .*sharpen-0\.80\.glsl$/.test(c))],
  audioNormalize: [true, (r) => r.commands.some((c) => c.startsWith("af set") && c.includes("dynaudnorm"))],
  audioProfile: ["night", (r) => r.commands.some((c) => c.startsWith("af set") && c.includes("acompressor"))],
  cropMode: ["fill", (r) => r.props.panscan === 1],
});

sent("subtitle style", {
  subFontSize: [48, (r) => r.props["sub-scale"] === 1.5],
  subFontColor: ["#FFE100", (r) => r.props["sub-color"] === "#80FFE100"],
  subOpacity: [0.5, (r) => String(r.props["sub-color"]).startsWith("#80")],
  subBorderColor: ["#112233", (r) => String(r.props["sub-border-color"]).endsWith("112233")],
  subMarginY: [20, (r) => r.props["sub-margin-y"] === 20 && r.props["sub-pos"] === 80],
  subAlignX: ["right", (r) => r.props["sub-align-x"] === "right"],
  subAssOverride: ["force", (r) => r.props["sub-ass-override"] === "force"],
  subStyle: ["box", (r) => r.props["sub-back-color"] !== "#00000000" && r.props["sub-shadow-offset"] === 0],
  subBoxColor: ["#204060", (r) => String(r.props["sub-back-color"]).endsWith("204060")],
  subBoxOpacity: [0.8, (r) => r.props["sub-back-color"] === "#66204060"], // 0.8 of 0.5
  subBold: [true, (r) => r.props["sub-bold"] === "yes"],
  subLineSpacing: [4, (r) => Math.abs(r.props["sub-line-spacing"] - 7.68) < 0.01],
});

sent("subtitles with an outline", {
  subStyle: ["outline", (r) => r.props["sub-border-size"] > 0 && r.props["sub-shadow-offset"] === 0],
  subBorderSize: [3, (r) => r.props["sub-border-size"] === 3],
});
scenario("an outline is there before its thickness is chosen", async (check) => {
  const app = await play({ subStyle: "outline" });
  const r = await app.told();
  await app.close();
  check("subStyle=outline", () => assert.equal(r.props["sub-border-size"], 1));
});

sent("motion and colour", {
  playerMotionInterp: [true, (r) => r.props.interpolation === "yes" && r.props["video-sync"] === "display-resample"],
  playerRtxHdr: [true, (r) => r.commands.some((c) => /^vf add @harborrtx:.*nvidia-true-hdr/.test(c))],
  playerHdrToSdr: [false, (r) => r.start.hdrToSdr === false],
  playerHdrOpaqueWindow: [true, (r) => r.start.embed === false],
});

const SVP = { playerSvp: true, svpVpyPath: "C:\\SVP\\ffdshow.vpy" };
const shaders = (r) => r.start.anime4kShaders?.length > 0 || String(r.props["glsl-shaders"] ?? "").length > 0;
const vapour = (r) => (r.start.extraOptions ?? "").includes("vf=vapoursynth=[C:/SVP/ffdshow.vpy]");

scenario("SVP rules over motion smoothing and RTX HDR", async (check) => {
  const app = await play({ ...SVP, playerMotionInterp: true, playerRtxHdr: true, mpvHwdec: "on" });
  const r = await app.told();
  await app.close();
  check("playerSvp + svpVpyPath", () => assert.ok(vapour(r)));
  check("playerSvp over playerMotionInterp", () => assert.notEqual(r.props.interpolation, "yes"));
  check("playerSvp over playerRtxHdr", () => assert.ok(!r.commands.some((c) => c.includes("nvidia-true-hdr"))));
  check("playerSvp over mpvHwdec", () => {
    const lines = r.start.extraOptions.split("\n");
    assert.equal(lines.filter((l) => l.startsWith("hwdec=")).at(-1), "hwdec=auto-copy");
  });
});
for (const [scope, src, on] of [["anime", movie, false], ["anime", anime, true], ["non-anime", movie, true], ["non-anime", anime, false]]) {
  scenario(`svpScope ${scope} on ${src === anime ? "anime" : "a film"}`, async (check) => {
    const app = await play({ ...SVP, svpScope: scope }, { src });
    const r = await app.told();
    await app.close();
    check(`svpScope=${scope}`, () => assert.equal(vapour(r), on));
  });
}
const A4K = { playerAnime4k: true, playerAnime4kFolder: "C:\\shaders" };
for (const [name, settings, src, test] of [
  ["playerAnime4k on anime", A4K, anime, shaders],
  ["playerAnime4kAnimeOnly leaves films alone", A4K, movie, (r) => !shaders(r)],
  ["playerAnime4kAnimeOnly off", { ...A4K, playerAnime4kAnimeOnly: false }, movie, shaders],
  ["playerAnime4kMode", { ...A4K, playerAnime4kMode: "C" }, anime, (r) => /Denoise/i.test(JSON.stringify(r.start.anime4kShaders))],
  ["playerAnime4kTier", { ...A4K, playerAnime4kTier: "fast" }, anime, (r) => !/_VL/.test(JSON.stringify(r.start.anime4kShaders))],
  ["mpvQuality=performance over playerAnime4kTier", { ...A4K, mpvQuality: "performance" }, anime, (r) => !/_VL/.test(JSON.stringify(r.start.anime4kShaders))],
  ["playerAnime4kTier default is the heavy one", A4K, anime, (r) => /_VL/.test(JSON.stringify(r.start.anime4kShaders))],
]) {
  scenario(name, async (check) => {
    const app = await play(settings, { src });
    const r = await app.told();
    await app.close();
    check(name, () => assert.ok(test(r), JSON.stringify([r.start.anime4kShaders, r.props["glsl-shaders"]])));
  });
}

const BOTH = [{ id: 1, lang: "ara", title: "Arabic", codec: "subrip", external: true, "external-filename": "C:\\subs\\film.ar.srt" }, { id: 2, lang: "ara", title: "Arabic", codec: "ass" }];
const picked = (r) => ({ aid: r.props.aid ?? 1, sid: r.props.sid ?? null });
for (const [name, settings, world, want] of [
  ["preferredAudioLangs", { preferredAudioLangs: ["English"] }, {}, { aid: 2 }],
  ["preferredAudioLangs, other choice", { preferredAudioLangs: ["French"] }, { audio: [...AUDIO, { id: 4, lang: "fre", codec: "aac" }] }, { aid: 4 }],
  ["trackBlockWords", { preferredAudioLangs: ["English"] }, { audio: [AUDIO[0], AUDIO[2], { ...AUDIO[1], id: 5 }] }, { aid: 5 }],
  ["trackBlockWords empty", { preferredAudioLangs: ["English"], trackBlockWords: [] }, { audio: [AUDIO[0], AUDIO[2], { ...AUDIO[1], id: 5 }] }, { aid: 3 }],
  ["Arabic first in this edition", { preferredSubLangs: ["English"] }, {}, { sid: 2 }],
  ["subtitlesOffByDefault stays off in this edition", { subtitlesOffByDefault: true }, {}, { sid: 2 }],
  ["preferEmbeddedSubs", { preferEmbeddedSubs: true }, { subs: BOTH }, { sid: 2 }],
  ["preferEmbeddedSubs off", {}, { subs: BOTH }, { sid: 1 }],
  ["preferredSubLangs", { preferredSubLangs: ["French"] }, { subs: [SUBS[0], SUBS[2]] }, { sid: 3 }],
  ["forcedSubsWhenNativeAudio", { forcedSubsWhenNativeAudio: true, preferredAudioLangs: ["Arabic"] }, { audio: [{ id: 1, lang: "ara", codec: "aac", selected: true }], subs: [SUBS[1], { id: 4, lang: "ara", title: "Arabic Forced", codec: "subrip", forced: true }] }, { sid: 4 }],
]) {
  scenario(name, async (check) => {
    const app = await play({ aiAutoTranslate: false, ...settings }, { world });
    const got = picked(await app.told());
    await app.close();
    check(name, () => assert.deepEqual({ ...got, ...want }, got));
  });
}

const chapters = [{ title: "Recap", time: 0 }, { title: "Opening", time: 60 }, { title: "Part A", time: 150 }, { title: "Ending", time: 1300 }];
for (const [key, at, to] of [["autoSkipRecap", 10, 60], ["autoSkipIntro", 70, 150], ["autoSkipOutro", 1310, 1440]]) {
  scenario(key, async (check) => {
    const world = { chapters, at };
    const [on, off] = await Promise.all([play({ [key]: true }, { world }), play({}, { world })]);
    const seeks = async (app) => (await app.told()).commands.filter((c) => c.startsWith("seek")).map((c) => Number(c.split(" ")[1]));
    const [now, before] = [await seeks(on), await seeks(off)];
    await Promise.all([on.close(), off.close()]);
    check(key, () => {
      assert.ok(now.some((s) => Math.abs(s - to) < 3), `seeks: ${now}`);
      assert.ok(!before.some((s) => Math.abs(s - to) < 3), "the default skips too");
    });
  });
}
const skipButton = (app) => app.page.evaluate(() => [...document.querySelectorAll("button")].some((b) => /تخط/.test(b.textContent) && Number(getComputedStyle(b.parentElement).opacity) > 0.5));
scenario("skip button", async (check) => {
  const world = { chapters, at: 70 };
  const plain = await play({}, { world });
  const none = await play({ showSkipButton: false }, { world });
  const brief = await play({ skipButtonHideSec: 1 }, { world, wait: 3500 });
  const seen = [await skipButton(plain), await skipButton(none), await skipButton(brief)];
  await Promise.all([plain, none, brief].map((a) => a.close()));
  check("showSkipButton", () => assert.deepEqual(seen.slice(0, 2), [true, false]));
  check("skipButtonHideSec", () => assert.equal(seen[2], false));
});

const press = async (app, key) => {
  await app.page.keyboard.press(key);
  await app.page.waitForTimeout(350);
};
scenario("keys and steps", async (check) => {
  const app = await play({ seekBackStepSec: 30, seekForwardStepSec: 60, hotkeys: { playerMute: "j" } });
  const jump = async (key) => {
    const before = await app.page.evaluate(() => window.__mpv.pos);
    await press(app, key);
    const seek = (await app.told()).commands.filter((c) => c.startsWith("seek")).at(-1);
    return seek ? Number(seek.split(" ")[1]) - before : 0;
  };
  const forward = await jump("ArrowRight");
  const back = await jump("ArrowLeft");
  await press(app, "j");
  const muted = (await app.told()).props.mute;
  check("hotkeys", () => assert.equal(muted, true));
  check("seekForwardStepSec", () => assert.ok(Math.abs(forward - 60) < 1.5, `${forward}`));
  check("seekBackStepSec", () => assert.ok(Math.abs(back + 30) < 1.5, `${back}`));
  await app.close();
});

/** Both sides of a setting that is only seen on the screen. */
function seen(name, settings, options, act, want) {
  scenario(name, async (check) => {
    const { with: base, ...world } = options;
    const [plain, changed] = await Promise.all([play(base, world), play({ ...base, ...settings }, world)]);
    const got = [await act(plain), await act(changed)];
    await Promise.all([plain.close(), changed.close()]);
    check(name, () => assert.deepEqual(got, want, `${JSON.stringify(got)} instead of ${JSON.stringify(want)}`));
  });
}
const has = (app, words) => app.page.evaluate((w) => document.body.innerText.includes(w), words);
const wake = async (app) => {
  await app.page.mouse.move(700, 500);
  await app.page.mouse.move(720, 520);
  await app.page.waitForTimeout(400);
};
const escape = async (app) => {
  await press(app, "Escape");
  await app.page.waitForTimeout(400);
  const calls = await app.calls();
  return ["window_fullscreen_exit", "mpv_stop"].filter((cmd) => calls.some((c) => c.cmd === cmd));
};
seen("playerConfirmLeave", { playerConfirmLeave: false }, { with: { playerEscExitsFullscreen: false } }, escape, [[], ["mpv_stop"]]);
seen("playerEscExitsFullscreen", { playerEscExitsFullscreen: false }, {}, escape, [["window_fullscreen_exit"], []]);
seen("keyboardPauseShowsControls", { keyboardPauseShowsControls: false }, { wait: 5000 }, async (app) => {
  await press(app, " ");
  return app.page.evaluate(() => { for (let e = document.querySelector("h1"); e; e = e.parentElement) if (getComputedStyle(e).opacity === "0") return false; return true; });
}, [true, false]);
seen("playerVolumeHud", { playerVolumeHud: false }, {}, async (app) => {
  await press(app, "ArrowUp");
  return app.page.evaluate(() => [...document.querySelectorAll("span")].some((d) => /^\d+%$/.test(d.innerText.trim()) && d.checkVisibility({ opacityProperty: true })));
}, [true, false]);
const titleOf = async (app) => {
  await wake(app);
  return app.page.evaluate(() => { const h = [...document.querySelectorAll("h1")].find((e) => e.checkVisibility()); return h && [h.innerText.trim(), getComputedStyle(h).fontSize]; });
};
seen("playerTitleScale", { playerTitleScale: 1.6 }, { src: episode }, titleOf, [["الحلقة 1", "21px"], ["الحلقة 1", "34px"]]);
seen("playerTitleSeriesFirst", { playerTitleSeriesFirst: true }, { src: episode }, async (app) => (await titleOf(app))[0], ["الحلقة 1", "مسلسل رقم 1 · م1 ح1"]);
const near = { src: episode, world: { at: 1405 }, wait: 1500 };
const nextCard = (app) => has(app, "التالي بعد");
seen("nextEpisodeLeadSec", { nextEpisodeLeadSec: 0 }, near, nextCard, [true, false]);
seen("autoPlayNextEpisode", { autoPlayNextEpisode: false }, { src: episode }, async (app) => {
  await app.page.evaluate(() => {
    window.__mpv.seek(1439.8);
    window.__uiEmit("mpv://event", { event: "end-file", reason: "eof" });
  });
  for (let i = 0; i < 20; i++) {
    // On its way to the episode, or already telling that nothing here can play it.
    if ((await has(app, "الحلقة 2")) || (await has(app, "م1 ح2"))) return true;
    await app.page.waitForTimeout(500);
  }
  return false;
}, [true, false]);
const stopped = { storage: { "harbor.resume": JSON.stringify({ [movie.meta.id]: { ms: 600_000, t: Date.now() } }) } };
const startedAt = async (app) => (await app.told()).start.startAt ?? (await app.told()).start.startAtSec ?? 0;
seen("resumePlayback", { resumePlayback: false }, stopped, startedAt, [600, 0]);
seen("resumePrompt", { resumePrompt: true }, stopped, async (app) => [await startedAt(app), await has(app, "متابعة")], [[600, false], [0, true]]);
seen("showQualityInfo", { showQualityInfo: true }, { src: { ...movie, streamRef: { quality: "4K · HEVC · 18.2 GB" } } }, (app) => wake(app).then(() => has(app, "4K · HEVC · 18.2 GB")), [false, true]);
seen("customPlaybackSpeeds and customSleepMinutes", { customPlaybackSpeeds: [1.35], customSleepMinutes: [17] }, {}, async (app) => {
  await wake(app);
  await app.page.locator("button:has(.lucide-gauge)").first().click();
  await app.page.waitForTimeout(400);
  return app.page.evaluate(() => ["1.35", "17"].map((n) => new RegExp(`(^|[^0-9.])${n}([^0-9.]|$)`, "m").test(document.body.innerText)));
}, [[false, false], [true, true]]);
seen("songIdEnabled", { songIdEnabled: true }, {}, async (app) => { await wake(app); return app.page.locator('button[aria-label="Identify song"], button[aria-label="تعرّف على الأغنية"]').count(); }, [0, 1]);

// What the player draws.
const look = (app) =>
  app.page.evaluate(() => {
    const sub = document.querySelector("[data-subtitle]");
    const text = sub?.querySelector("[style*='font-size']");
    return {
      black: document.documentElement.dataset.playerBlack ?? null,
      sub: sub && { bottom: sub.style.bottom, opacity: sub.style.opacity, size: text?.style.fontSize, color: text?.style.color, lineHeight: text?.style.lineHeight, html: sub.innerHTML },
      text: document.body.innerText,
      html: document.body.innerHTML,
    };
  });
scenario("what the player draws", async (check) => {
  const plain = await play({}, { src: episode });
  const changed = await play(
    { subFontSize: 48, subMarginY: 25, subOpacity: 0.7, subFontColor: "#FFE100", subLineSpacing: 5, subStyle: "box", playerMenuBlack: true, playerTitleScale: 1.6, seekBarStyle: "rainbow", seekBarHeight: 11, seekDotShape: "square", seekDotSize: 27, playerVolumeHudPosition: "center" },
    { src: episode },
  );
  for (const app of [plain, changed]) {
    await app.page.mouse.move(700, 500);
    await app.page.mouse.move(720, 520);
    await app.page.waitForTimeout(500);
  }
  const [a, b] = [await look(plain), await look(changed)];
  const hud = {};
  for (const [name, app] of [["plain", plain], ["changed", changed]]) {
    await press(app, "ArrowUp");
    hud[name] = await app.page.evaluate(() => {
      const el = [...document.querySelectorAll("span")].find((d) => /^\d+%$/.test(d.innerText.trim()) && d.checkVisibility({ opacityProperty: true }));
      const r = el?.getBoundingClientRect();
      return r ? { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } : null;
    });
  }
  await Promise.all([plain.close(), changed.close()]);
  check("playerMenuBlack", () => assert.deepEqual([a.black, b.black], [null, "on"]));
  // The controls are on screen here: the subtitles keep above them, or at their own margin when that is higher.
  const margin = ({ sub }) => sub.bottom.match(/^max\((\d+%), \d+px\)$/)?.[1];
  check("subMarginY (drawn)", () => assert.deepEqual([margin(a), margin(b)], ["12%", "25%"]));
  check("subOpacity (drawn)", () => assert.equal(b.sub.opacity, "0.7"));
  check("subFontSize (drawn)", () => assert.ok(parseFloat(b.sub.size) > parseFloat(a.sub.size) * 1.3, `${a.sub.size} ${b.sub.size}`));
  check("subFontColor (drawn)", () => assert.equal(b.sub.color, "rgb(255, 225, 0)"));
  check("subLineSpacing (drawn)", () => assert.ok(parseFloat(b.sub.lineHeight) > parseFloat(a.sub.lineHeight), `${a.sub.lineHeight} ${b.sub.lineHeight}`));
  check("subStyle (drawn)", () => assert.ok(b.sub.html.includes("backdrop-filter") && !a.sub.html.includes("backdrop-filter")));
  check("seekBarStyle", () => assert.ok(/linear-gradient\([^)]*(rgb|#|hsl)/.test(b.html) && b.html !== a.html));
  check("seekBarHeight", () => assert.ok(b.html.includes("height: 11px") && !a.html.includes("height: 11px")));
  check("seekDotSize", () => assert.ok(b.html.includes("width: 27px") && !a.html.includes("width: 27px")));
  check("playerVolumeHudPosition", () => assert.ok(hud.plain && hud.changed && hud.changed.y - hud.plain.y > 100, JSON.stringify(hud)));
});

const bar = (app) => wake(app).then(() => app.page.evaluate(() => document.querySelector("[class*='group/seek']")?.outerHTML ?? ""));
const drawn = (pattern) => async (app) => pattern.test(await bar(app));
seen("seekBarColor", { seekBarColor: "#12ab34" }, {}, drawn(/#12ab34|rgb\(18, 171, 52\)/), [false, true]);
seen("seekDotShape hidden", { seekDotShape: "hidden" }, {}, drawn(/width: 16px/), [true, false]);
seen("seekDotImage", { seekDotShape: "image", seekDotImage: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }, {}, drawn(/R0lGODlhAQABAAAAACw=/), [false, true]);
seen("seekBarImage", { seekBarStyle: "image", seekBarImage: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" }, {}, drawn(/R0lGODlhAQABAAAAACw=/), [false, true]);
seen("playerAnime4kIndicator", { playerAnime4kIndicator: false }, { src: anime, with: A4K }, (app) => wake(app).then(() => app.page.evaluate(() => [...document.querySelectorAll("[class*='top-[3.25rem]']")].some((e) => e.innerText.includes("Anime4K") && e.checkVisibility({ opacityProperty: true })))), [true, false]);
seen("seekPreviewEnabled", { seekPreviewEnabled: false }, { src: { ...movie, url: "https://video.example.com/film.mkv" } }, async (app) => {
  await wake(app);
  const box = await app.page.locator("[class*='group/seek']").first().boundingBox();
  await app.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await app.page.waitForTimeout(1500);
  return [...new Set((await app.told()).calls.map((c) => c.cmd).filter((c) => /trick|thumb/i.test(c)))];
}, [["thumbs_set_url", "thumbs_spawn_eager", "thumbs_get"], []]);

// The bar with everything on it, in both looks. Two controls wait for more than
// a layout: drawing needs a room with guests, recording a live channel.
const IDS = "back title-info window-controls time-start time-end volume prev-episode seek-back play-pause seek-forward next-episode pick-another audio-menu subtitle-menu aspect-menu anime4k-menu hdr-toggle frame-gen speed-menu screenshot song-id pip cast fullscreen".split(" ");
const NAMES = ["رجوع", "تصغير", "كتم الصوت", "الحلقة السابقة", "رجوع 10", "إيقاف مؤقت", "تقديم 10", "الحلقة التالية", "تغيير المصدر", "الصوت", "الترجمات", "الصورة", "تحسين Anime4K", "بدّل HDR", "تشغيل/إيقاف توليد الفريمات", "السرعة ومؤقت", "لقطة شاشة", "تعرّف على الأغنية", "صورة داخل صورة", "العرض على التلفزيون", "ملء الشاشة"];
const slotOf = (id) => (/^(back|title-info)$/.test(id) ? "top-left" : id === "window-controls" ? "top-right" : /menu|toggle|gen|shot|song|pip|cast|full|pick/.test(id) ? "bottom-right" : "bottom-left");
for (const theme of ["default", "stremio"]) {
  scenario(`playerChromeTheme ${theme}: every control`, async (check) => {
    const extra = theme === "default" ? ["download"] : [];
    const controls = [...IDS, ...extra].map((id, order) => ({ id, slot: slotOf(id), order }));
    const layouts = { profiles: [{ id: "a", name: "all", themeId: theme, config: { rev: 2, controls }, createdAt: 1, modifiedAt: 1 }], active: { [theme]: "a" } };
    const app = await play(
      { playerChromeTheme: theme, songIdEnabled: true, playerAnime4kFolder: "C:\\shaders" },
      { src: { ...episode, url: "https://video.example.com/show.mkv" }, storage: { "harbor.player.chrome.profiles.v1": JSON.stringify(layouts) } },
    );
    await wake(app);
    const shown = await app.page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.checkVisibility({ opacityProperty: true }) && b.getBoundingClientRect().width > 0).map((b) => b.getAttribute("aria-label") ?? ""));
    await app.close();
    for (const name of [...NAMES, ...(extra.length ? ["تنزيل"] : [])]) check(name, () => assert.ok(shown.some((s) => s.startsWith(name)), `${name} is not in ${shown}`));
  });
}

for (const s of scenarios.filter((s) => s.name.includes(only))) {
  const check = (name, fn) => {
    try {
      fn();
      passed++;
    } catch (e) {
      failed++;
      console.log(`FAIL ${s.name} / ${name}: ${e.message.split("\n")[0].slice(0, 300)}`);
    }
  };
  try {
    await s.run(check);
  } catch (e) {
    failed++;
    console.log(`FAIL ${s.name}: ${String(e).split("\n")[0].slice(0, 300)}`);
  }
}
await close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
