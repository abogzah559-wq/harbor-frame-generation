// The sound's way to the chosen device, with the real mpv bridge on a stand-in.
import { useRef, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { audioLogger } from "@/lib/player/audio-reports";
import type { PlayerBridge } from "@/lib/player/bridge";
import type { Settings } from "@/lib/settings";
import { DEFAULT } from "@/lib/settings/defaults";
import { fakeMpv } from "@/lib/testing/fake-mpv";
import { renderHook } from "@/lib/testing/render-hook";
import type { PlayerSrc } from "@/lib/view";
import { useAudioOutput } from "./use-audio-output";
import { usePlayerBridge } from "./use-player-bridge";

const world = vi.hoisted(() => ({ mpv: null as unknown as ReturnType<typeof import("@/lib/testing/fake-mpv").fakeMpv>, update: (_: object) => {} }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: (cmd: string, args?: Record<string, unknown>) => world.mpv.invoke(cmd, args) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: (event: string, cb: (e: { payload: unknown }) => void) => world.mpv.listen(event, cb) }));
vi.mock("@/lib/settings", () => ({ useSettings: () => ({ update: (patch: object) => world.update(patch) }) }));
vi.mock("../player-utils", async () => {
  const { createMpvBridge } = await import("@/lib/player/mpv");
  return { pickBridge: async () => ({ engine: "mpv", bridge: { ...createMpvBridge(), attach: () => {} } }) };
});

const SPEAKERS = { name: "wasapi/{aaaa}", description: "Speakers (Realtek(R) Audio)" };
const HEADSET = { name: "wasapi/{bbbb}", description: "Headphones (Sara's AirPods)" };
const src = { url: "C:\\films\\e1.mkv", title: "Film", meta: { id: "tt1", type: "movie", name: "Film" } } as PlayerSrc;

function usePlayer({ src }: { src: PlayerSrc }) {
  const bridgeRef = useRef<PlayerBridge | null>(null);
  const mount = useRef({} as HTMLDivElement);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT, audioDevice: HEADSET.name, audioDeviceName: HEADSET.description, audioDeviceAway: "" });
  world.update = (patch) => setSettings((s) => ({ ...s, ...patch }));
  const { snap, engine, bridgeReady } = usePlayerBridge({ bridgeRef, videoMountRef: mount, src, settings });
  const notice = useAudioOutput({ bridgeRef, bridgeReady, src, snap, engine, settings });
  return { bridge: bridgeRef, notice, settings };
}

const lines: string[] = [];
let close = async () => {};
beforeEach(() => {
  lines.length = 0;
  for (const level of ["warn", "info", "error"] as const) vi.spyOn(console, level).mockImplementation((...a) => void lines.push(a.join(" ")));
});
afterEach(async () => {
  await close();
  vi.restoreAllMocks();
});

async function play(connected: object[]) {
  world.mpv = fakeMpv();
  const { mpv } = world;
  const plug = (devices: object[]) => (mpv.answers.mpv_audio_devices = () => devices);
  plug(connected);
  const player = await renderHook(usePlayer, { src });
  await player.act(() => player.result.current.bridge.current!.load({ url: src.url }));
  close = player.unmount;
  const report = (more: object) => player.act(() => mpv.emit("mpv://event", { event: "audio", ...more }));
  return {
    mpv,
    now: () => player.result.current,
    output: () => mpv.set("audio-device").at(-1),
    open: (url: string) => player.act(() => player.result.current.bridge.current!.load({ url })),
    /** mpv is asked to say when devices come and go. */
    watched: () => mpv.called("mpv_watch_audio_devices").length > 0,
    plug: async (devices: object[]) => {
      plug(devices);
      await report({ state: "devices-changed" });
    },
    refused: () => report({ state: "recovered", steps: ["default-device"], device: HEADSET.name }),
    again: () => player.act(() => player.result.current.bridge.current!.setAudioDevice!(player.result.current.settings)),
  };
}

it("goes back to a headset that dropped out in the middle of a film", async () => {
  const { output, refused, plug, watched, now } = await play([SPEAKERS, HEADSET]);
  expect([output(), watched()]).toEqual([HEADSET.name, false]);
  await refused();
  expect(watched()).toBe(true);
  expect(now().notice).toBeTruthy();
  await plug([SPEAKERS]);
  expect(output()).toBe("auto");
  expect(now().settings).toMatchObject({ audioDevice: "", audioDeviceAway: HEADSET.name });
  await plug([SPEAKERS, HEADSET]);
  expect(output()).toBe(HEADSET.name);
  expect(now().settings).toMatchObject({ audioDevice: HEADSET.name, audioDeviceAway: "" });
});

it("waits from the start for a device that is not there", async () => {
  const { mpv, output, plug, watched } = await play([SPEAKERS]);
  expect([output(), watched()]).toEqual(["auto", true]);
  const order = mpv.calls.map((c) => c.cmd);
  expect(order.lastIndexOf("mpv_watch_audio_devices")).toBeGreaterThan(order.indexOf("mpv_start"));
  await plug([SPEAKERS, HEADSET]);
  expect(output()).toBe(HEADSET.name);
});

it("leaves a device that would not open alone, until the next file", async () => {
  const { output, refused, plug, open, again } = await play([SPEAKERS, HEADSET]);
  await refused();
  await plug([SPEAKERS, HEADSET]);
  await again();
  expect(output()).toBe("auto");
  await open("C:\\films\\e2.mkv");
  await again();
  expect(output()).toBe(HEADSET.name);
});

it("writes no device names to the log", async () => {
  const { refused, plug } = await play([SPEAKERS, HEADSET]);
  await refused();
  await plug([SPEAKERS]);
  await plug([SPEAKERS, HEADSET]);
  expect(lines.filter((l) => l.startsWith("[player] audio device"))).toEqual([
    "[player] audio device not connected, using the system default",
    "[player] audio device connected again, using it",
  ]);
  const log = audioLogger();
  log("ao/wasapi", "v", "Selecting device '{0.0.0.00000000}.{bbbb}' (Headphones (Sara's AirPods))");
  log("ao/wasapi", "v", "Device name: Sara's AirPods");
  log("ao/wasapi", "error", "'{0.0.0.00000000}.{bbbb}' (Headphones (Sara's AirPods))");
  log("ao/wasapi", "error", "Error opening device (Sara's AirPods): 0x88890004");
  log("ao/wasapi", "error", "Received failure from audio thread");
  log("cplayer", "info", "AO: [wasapi] 48000Hz stereo 2ch float");
  expect(lines.join("\n")).not.toMatch(/sara|airpods|bbbb/i);
  expect(lines.slice(-6)).toEqual([
    "[mpv] v ao/wasapi: Selecting device …",
    "[mpv] v ao/wasapi: Device name …",
    "[mpv] error ao/wasapi: …",
    "[mpv] error ao/wasapi: Error opening device … 0x88890004",
    "[mpv] error ao/wasapi: Received failure from audio thread",
    "[mpv] info cplayer: AO: [wasapi] 48000Hz stereo 2ch float",
  ]);
});
