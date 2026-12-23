// The way the sound takes: the output device row in the settings, a saved
// device that no longer exists, and what the player says when sound is missing.
//
//   node tests/ui/audio-output.mjs [folder for screenshots]
import assert from "node:assert/strict";
import { join } from "node:path";
import { open, serve } from "./harness.mjs";

const shots = process.argv[2];
const SPEAKERS = { name: "wasapi/{aaaa}", description: "Speakers (Realtek(R) Audio)" };
const HEADSET = { name: "wasapi/{bbbb}", description: "Headphones (USB Audio)" };
/** Latin names are kept apart from the direction of the Arabic around them. */
const apart = (name) => `\u2068${name}\u2069`;
const DEAD = "wasapi/{18a8f417-dead}";

const server = await serve();
const run = async (name, options, test) => {
  const app = await open({
    server,
    width: 1600,
    height: 1000,
    ...options,
    invoke: {
      mpv_audio_devices: [SPEAKERS, HEADSET],
      mpv_audio_default_device: SPEAKERS.description,
      mpv_probe: { available: true, binary: "", version: "mpv", error: null },
      ...options.invoke,
    },
  });
  try {
    await test(app);
    console.log(`ok   ${name}`);
  } catch (e) {
    process.exitCode = 1;
    console.log(`FAIL ${name}\n${e.stack}`);
    if (shots) await app.page.screenshot({ path: join(shots, `fail-${name}.png`) });
  } finally {
    await app.close();
  }
};

const savedDevice = (app) =>
  app.page.evaluate(() => {
    const { audioDevice, audioDeviceName, audioDeviceAway } = JSON.parse(localStorage.getItem("harbor.settings"));
    return [audioDevice, audioDeviceName, audioDeviceAway];
  });
const sees = (app, text) => app.page.getByText(text).first().waitFor({ timeout: 8000 });
const unsaved = (app) => app.page.getByText(/انتبه — عندك/).count();
const shot = async (app, name) => shots && app.page.screenshot({ path: join(shots, `${name}.png`) });

const openPanel = async (app) => {
  await app.goto("settings");
  await app.page.getByRole("button", { name: /^المشغ/ }).first().click();
};
const openRow = async (app) => {
  await openPanel(app);
  const row = app.page.getByText("جهاز الإخراج", { exact: true }).last();
  await row.scrollIntoViewIfNeeded();
  await sees(app, /الصوت طالع من:/);
  return app.page.locator("div.border-t").filter({ has: app.page.getByText("جهاز الإخراج", { exact: true }) }).last();
};

await run("a saved device that is gone is replaced by the default", { settings: { audioDevice: DEAD } }, async (app) => {
  const row = await openRow(app);
  await sees(app, /الجهاز اللي اخترته قبل ما عاد موجود/);
  await sees(app, `الصوت طالع من: ${apart(SPEAKERS.description)}`);
  assert.equal(await row.getByRole("button").first().innerText(), "افتراضي النظام");
  assert.ok(!(await row.innerText()).includes("18a8f417"), "the raw id is not shown");
  assert.equal(await unsaved(app), 0, "a correction is not the viewer's unsaved edit");
  await shot(app, "row-dead-device");
  await app.page.getByRole("button", { name: "خلّه على الافتراضي" }).click();
  assert.deepEqual(await savedDevice(app), ["", "", ""]);
  assert.equal(await app.page.getByText(/ما عاد موجود/).count(), 0);
});

await run(
  "a device that got a new id is found by its name",
  { settings: { audioDevice: DEAD, audioDeviceName: HEADSET.description } },
  async (app) => {
    await openRow(app);
    await sees(app, `الصوت طالع من: ${apart(HEADSET.description)}`);
    assert.equal(await unsaved(app), 0);
  },
);

await run(
  "an unplugged device is taken up again when it returns",
  {
    settings: { audioDevice: HEADSET.name, audioDeviceName: HEADSET.description },
    invoke: { mpv_audio_devices: () => (window.__plugged ? [window.__speakers, window.__headset] : [window.__speakers]) },
  },
  async (app) => {
    await app.page.evaluate(([s, h]) => Object.assign(window, { __speakers: s, __headset: h }), [SPEAKERS, HEADSET]);
    await openRow(app);
    await sees(app, `«${apart(HEADSET.description)}» مو موصول الحين`);
    await shot(app, "row-unplugged-device");
    await app.page.evaluate(() => {
      window.__plugged = true;
      window.dispatchEvent(new Event("focus"));
    });
    await sees(app, `الصوت طالع من: ${apart(HEADSET.description)}`);
    assert.equal(await app.page.getByText(/مو موصول الحين/).count(), 0);
    assert.deepEqual(await savedDevice(app), [HEADSET.name, HEADSET.description, ""]);
    assert.equal(await unsaved(app), 0);
  },
);

await run(
  "choosing a device and testing it",
  {
    invoke: {
      mpv_audio_test: async ({ device, unmute }) => {
        if (!window.__heard) await new Promise((done) => (window.__endTone = done));
        window.__heard = true;
        if (device.includes("bbbb")) return { played: false, mixerMuted: false, error: "busy" };
        return { played: true, mixerMuted: !unmute, error: null };
      },
    },
  },
  async (app) => {
    const row = await openRow(app);
    const test = app.page.getByRole("button", { name: "اختبار الصوت" });
    await test.click();
    await sees(app, "تشتغل النغمة…");
    await app.page.evaluate(() => window.__endTone());
    await sees(app, /هاربور مكتوم في خالط الصوت/);
    await row.scrollIntoViewIfNeeded();
    await shot(app, "row-mixer-muted");
    await app.page.getByRole("button", { name: "إلغاء الكتم وإعادة الاختبار" }).click();
    await sees(app, /^اشتغلت النغمة/);
    await row.getByRole("button").first().click();
    await app.page.getByRole("listbox").waitFor();
    await app.page.waitForTimeout(400);
    await shot(app, "row-list");
    await app.page.getByRole("option", { name: HEADSET.description }).click();
    assert.deepEqual(await savedDevice(app), [HEADSET.name, HEADSET.description, ""]);
    await test.click();
    await sees(app, /هذا الجهاز ما اشتغل/);
    await sees(app, "انتبه — عندك تغيير واحد غير محفوظ.");
    await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(app, "row-test-failed");
    const calls = await app.calls("mpv_audio_test");
    assert.deepEqual(calls.map((c) => [c.args.device, c.args.unmute]), [["auto", false], ["auto", true], [HEADSET.name, false]]);
  },
);

await run(
  "picking the device that is already set asks for another try",
  { settings: { audioDevice: HEADSET.name, audioDeviceName: HEADSET.description } },
  async (app) => {
    const row = await openRow(app);
    await app.page.evaluate(() =>
      window.addEventListener("harbor:audio-device-picked", (e) => (window.__picked = e.detail)),
    );
    await row.getByRole("button").first().click();
    await app.page.getByRole("option", { name: HEADSET.description }).click();
    assert.deepEqual(await app.page.evaluate(() => window.__picked), {
      audioDevice: HEADSET.name,
      audioDeviceName: HEADSET.description,
      audioDeviceAway: "",
    });
    assert.equal(await unsaved(app), 0);
  },
);

await run(
  "the row survives a list that never comes",
  { settings: { audioDevice: DEAD }, invoke: { mpv_audio_devices: () => new Promise(() => {}) } },
  async (app) => {
    await openPanel(app);
    await sees(app, "جارٍ البحث عن الأجهزة...");
    await sees(app, "الجهاز المحفوظ");
    assert.equal((await savedDevice(app))[0], DEAD);
  },
);

/** Start a file and let the stand-in mpv say that it plays. */
const play = async (app) => {
  await app.page.waitForFunction(() => window.harbor?.navigate);
  await app.page.waitForTimeout(500);
  await app.emit("harbor:open-file", "C:\\Videos\\Test film.mkv");
  await app.page.waitForFunction(() => window.__uiCalls.some((c) => c.cmd === "mpv_start"), null, { timeout: 15000 });
  const mpv = (name, data) => app.emit("mpv://event", { event: "property-change", name, data });
  await app.emit("mpv://event", { event: "file-loaded" });
  await mpv("duration", 5400);
  await mpv("dwidth", 1920);
  await mpv("dheight", 1080);
  await mpv("pause", false);
  await mpv("volume", 100);
  await mpv("mute", false);
  await mpv("track-list", [
    { id: 1, type: "video", selected: true },
    { id: 1, type: "audio", lang: "eng", codec: "aac", selected: true },
  ]);
  for (let i = 1; i <= 12; i++) {
    await mpv("time-pos", i / 4);
    await app.page.waitForTimeout(60);
  }
  return mpv;
};
const setTo = async (app, name) =>
  (await app.calls("mpv_set_property")).filter((c) => c.args.name === name).map((c) => c.args.value);

await run("playback with a dead saved device starts on the default and says so once", { settings: { audioDevice: DEAD } }, async (app) => {
  const lines = [];
  app.page.on("console", (m) => lines.push(m.text()));
  await play(app);
  const [start] = await app.calls("mpv_start");
  assert.ok(!(start.args.args.extraOptions ?? "").includes("audio-device"), "mpv never gets the dead id");
  await sees(app, /جهاز الصوت المحفوظ ما عاد موجود/);
  await shot(app, "player-device-notice");
  assert.deepEqual([...new Set(await setTo(app, "audio-device"))], ["auto"]);
  assert.deepEqual(await savedDevice(app), ["", "", DEAD]);
  assert.equal(lines.filter((l) => l.startsWith("[player] audio device not connected")).length, 1);
});

await run(
  "a slow device list does not hold playback",
  { settings: { audioDevice: DEAD }, invoke: { mpv_audio_devices: () => new Promise((r) => setTimeout(() => r([window.__s ?? { name: "wasapi/{aaaa}", description: "Speakers" }]), 2500)) } },
  async (app) => {
    await play(app);
    const [start] = await app.calls("mpv_start");
    assert.ok(start.args.args.extraOptions.includes(`audio-device=${DEAD}`));
    await sees(app, /جهاز الصوت المحفوظ ما عاد موجود/);
    assert.equal((await setTo(app, "audio-device")).at(-1), "auto");
  },
);

await run(
  "a connected device that does not open is left alone for this playback",
  { settings: { audioDevice: HEADSET.name, audioDeviceName: HEADSET.description } },
  async (app) => {
    const mpv = await play(app);
    assert.ok((await app.calls("mpv_start"))[0].args.args.extraOptions.includes(`audio-device=${HEADSET.name}`));
    await app.emit("mpv://event", { event: "audio", state: "recovered", steps: ["default-device"], device: HEADSET.name });
    await sees(app, /جهاز الصوت اللي اخترته ما اشتغل/);
    await mpv("track-list", [
      { id: 1, type: "video", selected: true },
      { id: 1, type: "audio", lang: "eng", codec: "aac", selected: true },
      { id: 1, type: "sub", lang: "ara", external: true },
    ]);
    await app.page.waitForTimeout(400);
    assert.equal((await setTo(app, "audio-device")).at(-1), "auto");
    assert.deepEqual(await savedDevice(app), [HEADSET.name, HEADSET.description, ""]);

    // Until it is picked again, although that changes nothing in the settings.
    const notice = app.page.getByText(/جهاز الصوت اللي اخترته ما اشتغل/);
    await notice.waitFor({ state: "detached", timeout: 12000 });
    await app.page.evaluate(
      (detail) => window.dispatchEvent(new CustomEvent("harbor:audio-device-picked", { detail })),
      { audioDevice: HEADSET.name, audioDeviceName: HEADSET.description, audioDeviceAway: "" },
    );
    await app.page.waitForTimeout(200);
    assert.equal((await setTo(app, "audio-device")).at(-1), HEADSET.name);
    await app.emit("mpv://event", { event: "audio", state: "recovered", steps: ["default-device"], device: HEADSET.name });
    await notice.waitFor({ timeout: 4000 });
  },
);

await run(
  "a notice that begins with a Latin device name reads from the right",
  {
    settings: { audioDevice: HEADSET.name, audioDeviceName: HEADSET.description },
    invoke: { mpv_audio_devices: [SPEAKERS] },
  },
  async (app) => {
    await play(app);
    const notice = app.page.getByText(`«${apart(HEADSET.description)}» مو موصول`);
    await notice.waitFor({ timeout: 8000 });
    await shot(app, "player-latin-name");
    const [name, bracket, rest, stop] = await notice.evaluate((el, parts) => {
      const text = el.firstChild;
      return parts.map((part) => {
        const range = document.createRange();
        const at = text.data.lastIndexOf(part);
        range.setStart(text, at);
        range.setEnd(text, at + part.length);
        return range.getBoundingClientRect().left;
      });
    }, ["Headphones", ")", "مو موصول", "."]);
    assert.ok(name < bracket, "the name itself reads from the left");
    assert.ok(rest < name, "the sentence goes on to the left of the name");
    assert.ok(stop < rest, "and ends there");
  },
);

await run(
  "mute is visible for as long as it lasts, and gone after a restart",
  { storage: { "harbor.player.volume.v1": JSON.stringify({ volume: 0, muted: true }) } },
  async (app) => {
    const mpv = await play(app);
    assert.deepEqual([(await setTo(app, "volume")).at(-1), (await setTo(app, "mute")).at(-1)], [100, false]);
    assert.equal(await app.page.getByText("الصوت مكتوم").count(), 0);
    await mpv("mute", true);
    await app.page.mouse.move(5, 5);
    await app.page.waitForTimeout(2600);
    await sees(app, "الصوت مكتوم");
    await shot(app, "player-muted");
    await mpv("mute", false);
    await app.page.waitForTimeout(200);
    assert.equal(await app.page.getByText("الصوت مكتوم").count(), 0);
  },
);

server.stop();
