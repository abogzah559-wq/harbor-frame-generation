import { beforeEach, describe, expect, it, vi } from "vitest";
import { audioDevicePatch, resolveAudioDevice, type AudioDevice, type SavedAudioDevice } from "./audio-device";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const SPEAKERS: AudioDevice = { name: "wasapi/{aaaa}", description: "Speakers (Realtek(R) Audio)" };
const HEADSET: AudioDevice = { name: "wasapi/{bbbb}", description: "Headphones (USB Audio)" };
const DEVICES = [{ name: "auto", description: "Autoselect device" }, SPEAKERS, HEADSET];

const saved = (audioDevice = "", audioDeviceName = "", audioDeviceAway = ""): SavedAudioDevice => ({
  audioDevice,
  audioDeviceName,
  audioDeviceAway,
});

describe("resolveAudioDevice", () => {
  it("keeps the system default for an empty or automatic choice", () => {
    for (const s of [saved(), saved("auto"), saved("", "Speakers (Realtek(R) Audio)")]) {
      expect(resolveAudioDevice(s, DEVICES)).toEqual({ id: "auto", name: "", state: "default" });
    }
  });

  it("finds a connected device by its id", () => {
    expect(resolveAudioDevice(saved(HEADSET.name), DEVICES)).toMatchObject({ id: HEADSET.name, state: "found" });
  });

  it("falls back to the default when the id is dead and there is no name", () => {
    expect(resolveAudioDevice(saved("wasapi/{dead}"), DEVICES)).toEqual({ id: "auto", name: "", state: "missing" });
  });

  it("finds the device again by name when its id changed", () => {
    const s = saved("wasapi/{dead}", "Speakers (Realtek(R) Audio)");
    expect(resolveAudioDevice(s, DEVICES)).toMatchObject({ id: SPEAKERS.name, state: "found" });
  });

  it("ignores the number Windows adds to a device installed again", () => {
    const again = { name: "wasapi/{cccc}", description: "Headphones (2- USB Audio)" };
    const s = saved("wasapi/{dead}", HEADSET.description);
    expect(resolveAudioDevice(s, [SPEAKERS, again])).toMatchObject({ id: again.name, state: "found" });
  });

  it("does not guess between devices with the same name", () => {
    const twin = { name: "wasapi/{cccc}", description: HEADSET.description };
    expect(resolveAudioDevice(saved("wasapi/{dead}", HEADSET.description), [HEADSET, twin])).toMatchObject({
      id: "auto",
      state: "missing",
    });
    expect(resolveAudioDevice(saved(twin.name, twin.description), [HEADSET, twin])).toMatchObject({ id: twin.name });
  });

  it("cannot judge an id without a device list", () => {
    expect(resolveAudioDevice(saved("wasapi/{dead}", "X"), [])).toEqual({
      id: "wasapi/{dead}",
      name: "X",
      state: "unverified",
    });
    const other = [{ name: "openal", description: "Default (openal)" }];
    expect(resolveAudioDevice(saved("wasapi/{dead}"), other).state).toBe("unverified");
    expect(resolveAudioDevice(saved("", "X", "wasapi/{dead}"), [])).toMatchObject({ id: "auto", state: "missing" });
  });

  it("takes up a device again when it comes back", () => {
    expect(resolveAudioDevice(saved("", HEADSET.description, HEADSET.name), DEVICES)).toMatchObject({
      id: HEADSET.name,
      state: "found",
    });
  });

  it("survives settings that lack the new fields or are damaged", () => {
    const old = { audioDevice: SPEAKERS.name } as SavedAudioDevice;
    expect(resolveAudioDevice(old, DEVICES)).toMatchObject({ id: SPEAKERS.name, state: "found" });
    const broken = { audioDevice: 7, audioDeviceName: null } as unknown as SavedAudioDevice;
    expect(resolveAudioDevice(broken, DEVICES).state).toBe("default");
  });
});

describe("audioDevicePatch", () => {
  const settle = (s: SavedAudioDevice, devices = DEVICES) => {
    const patch = audioDevicePatch(s, resolveAudioDevice(s, devices));
    const next = patch ?? s;
    // Settled settings stay as they are on the next check.
    expect(audioDevicePatch(next, resolveAudioDevice(next, devices))).toBeNull();
    return patch;
  };

  it("adds the name to a choice saved without one", () => {
    expect(settle(saved(SPEAKERS.name))).toEqual(saved(SPEAKERS.name, SPEAKERS.description));
    expect(settle(saved(SPEAKERS.name, SPEAKERS.description))).toBeNull();
  });

  it("replaces a changed id", () => {
    expect(settle(saved("wasapi/{dead}", HEADSET.description))).toEqual(saved(HEADSET.name, HEADSET.description));
  });

  it("moves to the default without forgetting the device, and back", () => {
    const away = settle(saved(HEADSET.name, HEADSET.description), [SPEAKERS])!;
    expect(away).toEqual(saved("", HEADSET.description, HEADSET.name));
    expect(settle(away)).toEqual(saved(HEADSET.name, HEADSET.description));
  });

  it("changes nothing without a device list or for the default", () => {
    expect(settle(saved("wasapi/{dead}"), [])).toBeNull();
    expect(settle(saved())).toBeNull();
  });
});

describe("prepareAudioDevice", () => {
  beforeEach(() => {
    vi.resetModules();
    invoke.mockReset();
  });

  it("asks nothing for the system default", async () => {
    const m = await import("./audio-device");
    await m.prepareAudioDevice(saved());
    expect(invoke).not.toHaveBeenCalled();
  });

  it("gives mpv a checked device from the first second", async () => {
    invoke.mockResolvedValue(DEVICES);
    const m = await import("./audio-device");
    await m.prepareAudioDevice(saved("wasapi/{dead}"));
    expect(m.audioDeviceForMpv(saved("wasapi/{dead}"))).toBe("auto");
    expect(m.audioDeviceForMpv(saved(SPEAKERS.name))).toBe(SPEAKERS.name);
  });

  it("does not hold playback for a slow or failing list", async () => {
    invoke.mockReturnValueOnce(new Promise(() => {}));
    const slow = await import("./audio-device");
    const start = Date.now();
    await slow.prepareAudioDevice(saved("wasapi/{dead}"), 30);
    expect(Date.now() - start).toBeLessThan(500);
    expect(slow.audioDeviceForMpv(saved("wasapi/{dead}"))).toBe("wasapi/{dead}");

    vi.resetModules();
    invoke.mockRejectedValueOnce(new Error("mpv init"));
    const failing = await import("./audio-device");
    await failing.prepareAudioDevice(saved("wasapi/{dead}"));
    expect(failing.audioDeviceForMpv(saved("wasapi/{dead}"))).toBe("wasapi/{dead}");
  });
});
