// Another source picked while the film plays, with the real mpv bridge on a stand-in for mpv.
import { useRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PlayerBridge } from "@/lib/player/bridge";
import { DEFAULT } from "@/lib/settings/defaults";
import type { Settings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";
import { fakeMpv } from "@/lib/testing/fake-mpv";
import { renderHook } from "@/lib/testing/render-hook";
import type { PlayerSrc } from "@/lib/view";
import { useAutoRetry } from "./use-auto-retry";
import { useBridgeLoad } from "./use-bridge-load";
import { usePlayerBridge } from "./use-player-bridge";
import { useResumeAutosave } from "./use-resume-autosave";
import { useStreamSwitcher } from "./use-stream-switcher";
import { useWakeReconnect } from "./use-wake-reconnect";

const world = vi.hoisted(() => ({ mpv: null as unknown as ReturnType<typeof import("@/lib/testing/fake-mpv").fakeMpv> }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: (cmd: string, args?: Record<string, unknown>) => world.mpv.invoke(cmd, args) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: (event: string, cb: (e: { payload: unknown }) => void) => world.mpv.listen(event, cb) }));
vi.mock("@/lib/settings", async () => {
  const { DEFAULT } = await import("@/lib/settings/defaults");
  return { useSettings: () => ({ settings: DEFAULT, update: () => {} }) };
});
vi.mock("@/lib/stremio-server", async (original) => ({ ...(await original<object>()), probeStremioServer: async () => true, buildTranscodedUrl: (url: string) => `http://127.0.0.1:11470/copy?of=${url}` }));
vi.mock("@/lib/stremio", () => ({ CLOUD_OK: /^tt/, libraryGetOne: () => library(), cloudWriteId: () => "", episodeFromVideoId: () => null }));
vi.mock("./use-stremio-sync", () => ({ videoIdFor: () => null }));
vi.mock("@/lib/streams/resolve", () => ({
  resolveStream: async (s: ScoredStream) => (await preparing(), { ok: true, data: { url: s.url, subtitles: [], notWebReady: true } }),
  resolveViaDebrids: async () => ({ ok: false }),
}));
vi.mock("mpegts.js", () => ({ default: {} })); // wants a page
vi.mock("../player-utils", async (original) => {
  const { createMpvBridge } = await import("@/lib/player/mpv");
  return { ...(await original<object>()), pickBridge: async () => ({ engine: "mpv", bridge: { ...createMpvBridge(), attach: () => {} } }) };
});

const film = (id: string, url: string) =>
  ({ url, title: id, startFromZero: true, headers: { Referer: "https://a.example/" }, meta: { id, type: "movie", name: id }, streamRef: { infoHash: null, resolution: "1080p" } }) as PlayerSrc;
const other = { url: "https://b.example/film.mkv", resolution: "4K", audio: { codec: "Other" }, cached: {} } as unknown as ScoredStream;
const openPicker = vi.fn();
const disk = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) });
const saved = (id: string) => JSON.parse(disk.get("harbor.resume") ?? "{}")[id]?.ms;
let transcode = false;
let library = async (): Promise<unknown> => null; // the account's saved position
let preparing = async (): Promise<void> => {}; // of the picked source

function usePlayer({ src, settings }: { src: PlayerSrc; settings: Settings }) {
  const refs = useRef({
    bridge: { current: null as PlayerBridge | null },
    mount: { current: {} as HTMLDivElement },
    off: { current: false },
    opened: { current: null as string | null },
  }).current;
  const { snap, bridgeReady, bridgeKey } = usePlayerBridge({ bridgeRef: refs.bridge, videoMountRef: refs.mount, src, settings });
  const { current, onSwitchStream } = useStreamSwitcher({ bridgeRef: refs.bridge, src, snap, debrids: [], openedRef: refs.opened });
  const { transcodedUrl } = useAutoRetry({ bridgeRef: refs.bridge, src: current, snap, stremioServerTranscode: transcode, instantPlay: false, inRoom: false, debrids: [], selfFrameReadyRef: refs.off, openPicker, engineFailure: false, isP2pEngine: false, engineStats: null });
  useWakeReconnect({ bridgeRef: refs.bridge, snap });
  useBridgeLoad({ bridgeRef: refs.bridge, inRoomRef: refs.off, isHostRef: refs.off, bridgeReady, bridgeKey, src: current, transcodedUrl, openedRef: refs.opened, season: undefined, episode: undefined, authKey: "k" });
  useResumeAutosave({ src: current, snap, season: undefined, episode: undefined });
  return { current, onSwitchStream, snap };
}

const props = { src: film("tt1", "https://a.example/film.mkv"), settings: { ...DEFAULT, playerEngine: "mpv" } as Settings };
let player: Awaited<ReturnType<typeof renderHook<typeof props, ReturnType<typeof usePlayer>>>>;
const wait = (sec: number) => player.act(() => vi.advanceTimersByTimeAsync(sec * 1000));
/** Every address mpv was told to open. */
const opened = () =>
  world.mpv.calls.flatMap(({ cmd, args }) =>
    cmd === "mpv_start" ? [(args.args as { url: string }).url] : cmd === "mpv_command" && (args.cmd as string[])[0] === "loadfile" ? [(args.cmd as string[])[1]] : [],
  );

beforeEach(async () => {
  vi.useFakeTimers();
  for (const level of ["warn", "info", "error"] as const) vi.spyOn(console, level).mockImplementation(() => {});
  openPicker.mockClear();
  disk.clear();
  transcode = false;
  library = async () => null;
  preparing = async () => {};
  world.mpv = fakeMpv();
  player = await renderHook(usePlayer, props);
  await wait(1);
  expect(opened()).toEqual([props.src.url]);
  world.mpv.property("time-pos", 600);
  await player.act(() => player.result.current.onSwitchStream(other));
  await wait(1);
});
afterEach(async () => {
  await player.unmount();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("opens the picked source once, and it is the one that plays", () => {
  expect(opened()).toEqual([props.src.url, other.url]);
  const { current } = player.result.current;
  expect([current.url, current.headers, current.streamRef?.resolution, current.meta]).toEqual([other.url, undefined, "4K", props.src.meta]);
});

it("goes back to the picked source after the computer slept", async () => {
  world.mpv.property("time-pos", 700);
  vi.setSystemTime(Date.now() + 3_600_000);
  await wait(3);
  expect(opened().slice(2)).toEqual([other.url]);
  expect(player.result.current.snap.source).toMatchObject({ url: other.url, startAtSec: 700 });
});

it("opens the picked source again when the player is rebuilt for a picture setting", async () => {
  await player.rerender({ ...props, settings: { ...props.settings, playerHdrToSdr: !props.settings.playerHdrToSdr } });
  await wait(1);
  expect(opened().slice(2)).toEqual([other.url]);
});

it("tries the picked source again when it fails to start", async () => {
  await wait(5); // the end of the file before is not a failure of this one
  await player.act(() => {
    world.mpv.property("time-pos", 0);
    world.mpv.emit("mpv://event", { event: "end-file", reason: "error", error: "loading failed" });
  });
  await wait(1);
  expect(player.result.current.snap.source?.url).toBe(other.url);
  expect(opened().slice(2)).toEqual([other.url]);
  expect(player.result.current.snap.source?.startAtSec).toBe(600);
});

it("keeps the saved position when a clip that says \"not ready\" is left for another source", async () => {
  const clip = async () => {
    world.mpv.property("duration", 30);
    for (let sec = 1; sec <= 12; sec++) {
      world.mpv.property("time-pos", sec);
      await wait(1);
    }
  };
  disk.set("harbor.resume", JSON.stringify({ tt1: { ms: 3_600_000, t: 1 } }));
  await player.act(clip);
  await player.act(() => player.result.current.onSwitchStream({ ...other, url: "https://c.example/clip.mkv" }));
  await player.act(clip);
  await player.act(() => player.result.current.onSwitchStream({ ...other, url: "https://d.example/film.mkv" }));
  expect([saved("tt1"), player.result.current.snap.source?.startAtSec]).toEqual([3_600_000, 3600]);
});

it("saves the position of the film that is left, under its own source", async () => {
  world.mpv.property("duration", 7200);
  world.mpv.property("time-pos", 900);
  await player.rerender({ ...props, src: film("tt2", "https://a.example/next.mkv") });
  expect([saved("tt1"), saved("tt2")]).toEqual([900_000, undefined]);
  const sources = JSON.stringify([...disk.entries()].filter(([k]) => k !== "harbor.resume"));
  expect(sources).toContain(other.url);
  expect(sources).not.toContain("next.mkv");
});

it("plays the converted copy of a film that cannot be decoded, and not over the next pick", async () => {
  transcode = true;
  await player.rerender({ ...props });
  const fail = () =>
    player.act(() => {
      world.mpv.property("time-pos", 0);
      world.mpv.emit("mpv://event", { event: "end-file", reason: "error", error: "unrecognized file format" });
    });
  await wait(5);
  await fail(); // the same address once more
  await wait(6);
  await fail(); // and then its copy
  await wait(6);
  expect(opened().slice(2)).toEqual([other.url, `http://127.0.0.1:11470/copy?of=${other.url}`]);
  expect(openPicker).not.toHaveBeenCalled();
  const next = "https://c.example/film.mkv";
  await player.act(() => player.result.current.onSwitchStream({ ...other, url: next }));
  await wait(3);
  expect(opened().slice(4)).toEqual([next]);
});

it("plays the first source when it is opened again later", async () => {
  await player.rerender({ ...props, src: film("tt2", "https://a.example/next.mkv") });
  await wait(1);
  await player.rerender({ ...props, src: { ...props.src } });
  await wait(1);
  expect([player.result.current.current.url, opened().at(-1)]).toEqual([props.src.url, props.src.url]);
});

it("does not put a source that was still being prepared over the next title", async () => {
  preparing = () => new Promise((done) => setTimeout(done, 3000));
  await player.act(async () => void player.result.current.onSwitchStream({ ...other, url: "https://c.example/slow.mkv" }));
  const next = film("tt2", "https://a.example/next.mkv");
  await player.rerender({ ...props, src: next });
  await wait(5);
  expect([player.result.current.current.url, opened().at(-1)]).toEqual([next.url, next.url]);
});

it("does not put the first source over the picked one when the saved position comes late", async () => {
  library = () => new Promise((done) => setTimeout(() => done(null), 3000));
  const next = { ...film("tt2", "https://a.example/next.mkv"), startFromZero: false };
  await player.rerender({ ...props, src: next });
  await wait(1);
  await player.act(() => player.result.current.onSwitchStream(other));
  await wait(5);
  expect([player.result.current.current.url, opened().at(-1)]).toEqual([other.url, other.url]);
  expect(opened()).not.toContain(next.url);
});

it("starts the next title with its own source", async () => {
  const next = film("tt2", "https://a.example/next.mkv");
  await player.rerender({ ...props, src: next });
  await wait(1);
  expect([player.result.current.current, opened().at(-1)]).toEqual([next, next.url]);
});
