import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CastDeviceInfo } from "@/lib/cast";
import { checkStreamCompat, getDeviceCaps } from "@/lib/cast/device-caps";
import { emptySnapshot, type PlayerBridge, type PlayerSnapshot, type TrackInfo } from "@/lib/player/bridge";
import { DEFAULT } from "@/lib/settings/defaults";
import { setFinishArabic } from "@/lib/subtitles/ai/state";
import { renderHook } from "@/lib/testing/render-hook";
import type { PlayerSrc } from "@/lib/view";
import { usePlayerCast } from "./use-player-cast";

const tv = vi.hoisted(() => ({
  loads: [] as { url: string; subtitle: { url?: string } | null }[],
  stops: 0,
  answer: async (): Promise<{ ok: boolean; error: string | null }> => ({ ok: true, error: null }),
  resolve: async (): Promise<unknown> => ({ kind: "compat", url: "http://x/film.mp4", caps: { label: "Chromecast" } }),
}));
vi.mock("@/lib/cast", async (original) => ({
  ...(await original<object>()),
  castLoad: (load: (typeof tv.loads)[number]) => (tv.loads.push(load), tv.answer()),
  castStop: async () => void tv.stops++,
  castStatus: async () => null,
}));
vi.mock("../cast-resolve", () => ({ resolveCompatibleCastUrl: () => tv.resolve() }));

const device = { id: "1", name: "Living room TV (2)", host: "10.0.0.2", port: 8009, model: "Chromecast", kind: "chromecast", control_url: null, audio_only: false } as CastDeviceInfo;
const src = { url: "http://x/film.mkv", title: "Film", meta: { id: "tt1", type: "movie", name: "Film" } } as PlayerSrc;
const arabic = (n: number): TrackInfo => ({ id: String(n), label: "", kind: "subtitle", selected: true, external: true, externalFilename: `C:\\cache\\ai-subs\\${n}.srt` });
const later = <T,>(value: T, ms: number) => new Promise<T>((r) => setTimeout(() => r(value), ms));

async function open() {
  const snapRef = { current: { ...emptySnapshot, subtitleTracks: [arabic(1)] } as PlayerSnapshot };
  const bridgeRef = { current: { pause() {}, play: async () => {} } as unknown as PlayerBridge };
  const cast = await renderHook((p: { src: PlayerSrc }) => usePlayerCast({ src: p.src, debrids: [], snapRef, bridgeRef, settings: DEFAULT }), { src });
  return {
    ...cast,
    snapRef,
    now: () => cast.result.current,
    pick: (more: Partial<CastDeviceInfo> = {}) => cast.act(() => void cast.result.current.onPickDevice({ ...device, ...more })),
    wait: (ms: number) => cast.act(() => vi.advanceTimersByTimeAsync(ms)),
  };
}
let cast: Awaited<ReturnType<typeof open>>;
const start = { answer: tv.answer, resolve: tv.resolve };
beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  Object.assign(tv, { loads: [], stops: 0, ...start });
  cast = await open();
  setFinishArabic(() => later(undefined, 5000));
});
afterEach(async () => {
  await cast.unmount();
  setFinishArabic(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("casts the subtitle file that is there after the wait", async () => {
  await cast.pick();
  await cast.wait(1000);
  expect([cast.now().castPreparing?.name, cast.now().castMenuOpen, tv.loads.length]).toEqual([device.name, false, 0]);
  cast.snapRef.current = { ...cast.snapRef.current, subtitleTracks: [arabic(2)] };
  await cast.wait(5000);
  expect(tv.loads.map((l) => l.subtitle?.url)).toEqual(["C:\\cache\\ai-subs\\2.srt"]);
  expect([cast.now().castPreparing, cast.now().castDevice?.name]).toEqual([null, device.name]);
});

it("does not start once the player is closed, on another film, or told not to", async () => {
  await cast.pick();
  await cast.wait(1000);
  await cast.act(() => cast.now().cancelCastPreparing());
  expect(cast.now().castPreparing).toBeNull();
  await cast.pick();
  await cast.wait(1000);
  await cast.rerender({ src: { ...src, url: "http://x/next.mkv" } });
  expect(cast.now().castPreparing).toBeNull();
  await cast.wait(20_000);
  await cast.pick();
  await cast.unmount();
  await vi.advanceTimersByTimeAsync(20_000);
  expect(tv.loads).toEqual([]);
});

it("starts once when another device is picked meanwhile", async () => {
  await cast.pick();
  await cast.wait(1000);
  await cast.pick({ name: "Bedroom" });
  await cast.wait(20_000);
  expect([tv.loads.length, cast.now().castDevice?.name]).toEqual([1, "Bedroom"]);
});

it("stops the TV when the player was closed while it was starting", async () => {
  tv.answer = () => later({ ok: true, error: null }, 3000);
  await cast.pick();
  await cast.wait(6000);
  expect([tv.loads.length, tv.stops]).toEqual([1, 0]);
  await cast.unmount();
  await vi.advanceTimersByTimeAsync(5000);
  expect(tv.stops).toBe(1);
});

it("says in Arabic what is wrong", async () => {
  const texts: (string | null | undefined)[] = [];
  await cast.pick({ audio_only: true });
  texts.push(cast.now().castIncompatError);
  const caps = getDeviceCaps(device);
  const { reasons } = checkStreamCompat({ title: "Film 2160p DV HDR10 AV1 HEVC TrueHD DTS EAC3 AC3 mkv" }, caps);
  expect(reasons).toHaveLength(11);
  for (const candidatesChecked of [0, 4]) {
    tv.resolve = async () => ({ kind: "incompatible", caps, reasons, candidatesChecked });
    await cast.pick();
    texts.push(cast.now().castIncompatError);
  }
  tv.resolve = async () => ({ kind: "needs-ffmpeg", caps, reasons });
  await cast.pick();
  const problem = () => cast.now().castErrorInfo;
  texts.push(problem()?.title, problem()?.message, ...(problem()?.steps ?? []));
  tv.resolve = async () => Promise.reject(new Error("no network"));
  await cast.pick();
  texts.push(cast.now().castIncompatError);
  tv.resolve = start.resolve;
  for (const error of ["connect: os error 10060", "ffmpeg spawn: not found", "ROKU_ECP_BLOCKED", "ROKU_ECP_NOT_FOUND", "ROKU_MEDIA_ASSISTANT_MISSING"]) {
    tv.answer = async () => ({ ok: false, error });
    await cast.pick({ kind: "roku" });
    await cast.wait(6000);
    texts.push(...(error.startsWith("connect") ? [cast.now().castError] : [problem()?.title, problem()?.message, ...(problem()?.steps ?? [])]));
  }
  expect(texts.length).toBeGreaterThan(25);
  for (const text of texts) {
    expect(text).toMatch(/[\u0600-\u06ff]/);
    expect(text).not.toMatch(/[a-z]+ (the|this|and|to|is|your|it) |os error|\{|undefined/);
  }
});
