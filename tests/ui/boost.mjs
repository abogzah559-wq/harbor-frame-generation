// A video too heavy for the graphics card: Boost says so for three seconds, the
// film goes on, and what can be done about it is in Boost's settings.
//
//   node tests/ui/boost.mjs [folder for pictures]
import { open } from "./harness.mjs";

const pictures = process.argv[2];
let failed = 0;
const check = (ok, name) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };

/** The player with a 4K film, on a card that makes 42 frames a second at 1080p. */
async function player(size = {}) {
  const app = await open({
    width: 1920, height: 1080, ...size, offline: true, storage: { "harbor.boost.on": "1" },
    invoke: {
      mpv_probe: () => ({ available: true, path: "mpv", version: "0.41" }),
      mpv_get_property: ({ name }) => {
        const p = (window.__mpv ??= { from: Date.now(), width: 3840, height: 2160, "container-fps": 23.976, "display-fps": 240, duration: 5400, speed: 1, pause: "no", path: "x", vf: "[]" });
        return name === "time-pos" ? 65 + (Date.now() - p.from) / 1000 : (p[name] ?? "");
      },
      mpv_command: ({ cmd }) => {
        if (cmd?.[0] === "vf" && window.__mpv) window.__mpv.vf = cmd[1] === "add" ? "harborfg" : "[]";
        return null;
      },
      boost_calibration_cached: () => ({ gen720: 102, gen1080: 42, gen1080Uhd: 36, threads: 2, gpu: "x" }),
      boost_framegen_script: ({ opts }) => { window.__size = opts.maxHeight; return "C:/x/a.vpy"; },
      boost_shader: () => "C:/x/f.glsl",
      boost_screen: () => ({ id: "A", width: 2560, height: 1440, hz: 240, hdr: false, adapter: "" }),
      boost_sample: () => ({ props: { "time-pos": 65 + (Date.now() - window.__mpv.from) / 1000, speed: 1, pause: "no" }, gpu: 62, vramMb: 3000 }),
      harbor_take_pending_file: () => { if (window.__opened) return null; window.__opened = true; return "C:\\v\\clip.mkv"; },
    },
  });
  const { page } = app;
  await page.waitForFunction(() => window.__uiCalls.some((c) => c.cmd === "mpv_start"), null, { timeout: 20_000 });
  const tell = (name, data) => app.emit("mpv://event", { event: "property-change", name, data });
  await app.emit("mpv://event", { event: "file-loaded" });
  const tracks = [{ id: 1, type: "video", selected: true }, { id: 1, type: "audio", lang: "eng", codec: "aac", selected: true }];
  for (const [k, v] of [["duration", 5400], ["dwidth", 3840], ["dheight", 2160], ["pause", false], ["volume", 80], ["mute", false], ["track-list", tracks]]) await tell(k, v);
  let at = 65;
  const play = async (seconds) => { for (let i = 0; i < seconds * 4; i++) { await tell("time-pos", (at += 0.25)); await page.waitForTimeout(250); } };
  const note = page.locator("[data-boost-note]");
  for (let i = 0; i < 80 && !(await note.count()); i++) await play(0.25);
  const settings = async () => {
    await page.mouse.move(905, 505);
    await page.mouse.move(900, 500);
    await page.locator('[aria-label="إعدادات توليد الفريمات"]').click();
    await page.waitForTimeout(600);
    return page.locator("[data-boost-answers] button");
  };
  return { app, page, play, note, settings };
}

{
  const { app, page, play, note, settings } = await player();
  const from = Date.now();
  check(await note.isVisible(), "it says so without the controls");
  check((await note.locator("button").count()) === 0 && (await page.evaluate(() => document.activeElement === document.body)), "with nothing to press, and it takes no focus");
  await page.waitForTimeout(400);
  if (pictures) await page.screenshot({ path: `${pictures}/boost-note.png` });
  while ((await note.count()) && Date.now() - from < 9000) await play(0.25);
  const ms = Date.now() - from;
  check(ms > 2000 && ms < 4500, `it goes by itself after three seconds (${ms} ms)`);
  await page.mouse.move(900, 700);
  await play(1);
  check((await note.count()) === 0, "and does not come back with the controls");
  const answers = await settings();
  check((await answers.count()) === 2, "the settings have both answers");
  check((await page.locator("body").innerText()).includes("هذا الفيديو يعمل بدون فريمات جديدة"), "and say that this video has none");
  if (pictures) await page.screenshot({ path: `${pictures}/boost-answers.png` });
  await answers.nth(1).click();
  await play(3);
  check((await answers.count()) === 1 && (await page.evaluate(() => window.__size)) === undefined, "without Boost: there is no filter, and smaller frames can still be allowed");
  await app.close();
}
{
  const { app, page, play, note, settings } = await player({ width: 1100, height: 640 });
  await page.waitForTimeout(400);
  const box = await note.boundingBox();
  check(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 1100 && box.y + box.height <= 640, "all of it is inside a small window");
  if (pictures) await page.screenshot({ path: `${pictures}/boost-note-small.png` });
  await play(3.5);
  await (await settings()).first().click();
  await play(4);
  check((await page.locator("[data-boost-answers]").count()) === 0 && (await page.evaluate(() => window.__size)) === 1080, "smaller frames allowed: they are made at 1080p");
  check((await page.locator('[role="switch"]').filter({ hasText: "السماح بدقة أقل للفريمات الجديدة" }).getAttribute("aria-checked")) === "true", "and the switch in the settings is on");
  await app.close();
}
{
  const { app, page } = await player();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
  check((await app.calls()).some((c) => c.cmd === "window_fullscreen_exit"), "Escape leaves the full screen, as without the note");
  await app.close();
}
process.exit(failed ? 1 : 0);
