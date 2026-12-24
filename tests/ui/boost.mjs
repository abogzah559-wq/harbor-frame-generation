// A video too heavy for the graphics card: Boost asks, the film goes on, and
// every key stays the player's.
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
  const card = page.locator("[data-boost-too-heavy]");
  for (let i = 0; i < 40 && !(await card.count()); i++) await play(0.5);
  return { app, page, play, card, pauses: async () => (await app.calls()).filter((c) => JSON.stringify(c).includes('"pause"')).length };
}

{
  const { app, page, play, card, pauses } = await player();
  await play(5);
  check(await card.isVisible(), "the card is on screen without the controls");
  check((await card.locator("button").count()) === 2, "it has two answers");
  check(await page.evaluate(() => document.activeElement === document.body), "it takes no focus");
  if (pictures) await page.screenshot({ path: `${pictures}/boost-asks.png` });
  const before = await pauses();
  await page.keyboard.press("Space");
  await play(0.5);
  check((await pauses()) > before && (await card.isVisible()), "Space is still the player's");
  await page.keyboard.press("Space");
  await play(16);
  check(!(await card.isVisible()), "after a while it leaves the picture");
  await page.mouse.move(900, 700);
  await play(0.5);
  check(await card.isVisible(), "and comes back with the controls");
  await card.locator("button").first().click();
  await play(4);
  check((await card.count()) === 0 && (await page.evaluate(() => window.__size)) === undefined, "without Boost: the card is gone and there is no filter");
  await page.mouse.move(905, 705);
  await page.locator('[aria-label="إعدادات توليد الفريمات"]').click();
  await page.waitForTimeout(600);
  check((await page.locator("body").innerText()).includes("هذا الفيديو يعمل بدون فريمات جديدة"), "the settings say that this video has none");
  if (pictures) await page.screenshot({ path: `${pictures}/boost-without.png` });
  await app.close();
}
{
  const { app, page, play, card } = await player({ width: 1100, height: 640 });
  await page.mouse.move(500, 300);
  await play(0.5);
  const box = await card.boundingBox();
  check(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1100 && box.y + box.height <= 640, "all of it is inside a small window");
  if (pictures) await page.screenshot({ path: `${pictures}/boost-asks-small.png` });
  await card.locator("button").nth(1).click();
  await play(4);
  check((await card.count()) === 0 && (await page.evaluate(() => window.__size)) === 1080, "smaller frames allowed: they are made at 1080p");
  await page.mouse.move(505, 305);
  await page.locator('[aria-label="إعدادات توليد الفريمات"]').click();
  await page.waitForTimeout(600);
  check((await page.locator('[role="switch"]').filter({ hasText: "السماح بدقة أقل للفريمات الجديدة" }).getAttribute("aria-checked")) === "true", "and the switch in the settings is on");
  await app.close();
}
{
  const { app, page, card } = await player();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1200);
  const left = (await app.calls()).some((c) => c.cmd === "window_fullscreen_exit");
  check(left && (await card.isVisible()), "Escape leaves the full screen, as without the card");
  await app.close();
}
process.exit(failed ? 1 : 0);
