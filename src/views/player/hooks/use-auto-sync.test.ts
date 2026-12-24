import { useRef } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { emptySnapshot, type PlayerBridge, type PlayerSource, type TrackInfo } from "@/lib/player/bridge";
import { DEFAULT } from "@/lib/settings/defaults";
import { renderHook } from "@/lib/testing/render-hook";
import { useAutoSync } from "./use-auto-sync";

const wait = vi.hoisted(() => ({ measured: (_: object | null) => {}, times: 0 }));
vi.mock("@/lib/subtitles/auto-sync", () => ({
  estimateSubtitleOffset: () => (wait.times++, new Promise((done) => (wait.measured = done))),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => {}, convertFileSrc: (p: string) => p }));
vi.mock("@tauri-apps/api/path", () => ({ tempDir: async () => "C:\\temp", join: async (...p: string[]) => p.join("\\") }));

const cues = [1, 2, 3, 4, 5].map((n) => ({ start: n * 10, end: n * 10 + 2, text: "x" }));
const addSubtitle = vi.fn(async (..._: unknown[]) => true);
const bridge = { getSelectedTrackCues: () => cues, getSelectedTrackUrl: () => "https://subs/film.srt", addSubtitle, setSubDelay: () => {} };
const film: PlayerSource = { url: "https://debrid/film.mkv" };
const track = (id: string, more: Partial<TrackInfo> = {}): TrackInfo => ({ id, label: id, kind: "subtitle", lang: "ara", selected: true, external: true, externalFilename: `C:\\temp\\harbor-subs\\${id}.srt`, ...more });

const start = (subtitleTracks: TrackInfo[], loaded = film) =>
  renderHook(
    (p: { subtitleTracks: TrackInfo[] }) =>
      useAutoSync({
        bridgeRef: useRef(bridge as unknown as PlayerBridge),
        loaded, engine: "mpv",
        snap: { ...emptySnapshot, durationSec: 5000, ...p },
        settings: { ...DEFAULT, subtitleAutoSync: true },
      }),
    { subtitleTracks },
  );

beforeEach(() => {
  addSubtitle.mockClear();
  wait.times = 0;
});

it("moves the subtitle although other tracks arrived while the sound was measured", async () => {
  const h = await start([track("7")]);
  await h.rerender({ subtitleTracks: [track("7"), track("8", { selected: false })] });
  await h.act(() => wait.measured({ offsetSec: 3, ratio: 1, confidence: 1 }));
  expect(addSubtitle).toHaveBeenCalledWith(expect.stringMatching(/harbor-subs\\autosync-\d+\.srt$/), "ara", expect.any(String), true);
  // The corrected file is not measured once more.
  await h.rerender({ subtitleTracks: [track("7", { selected: false }), track("9", { externalFilename: addSubtitle.mock.calls[0][0] as string })] });
  expect(wait.times).toBe(1);
  await h.unmount();
});

it("does nothing for a subtitle that is not chosen any more", async () => {
  const h = await start([track("7")]);
  await h.rerender({ subtitleTracks: [track("7", { selected: false }), track("8")] });
  const second = wait.measured;
  await h.rerender({ subtitleTracks: [track("7", { selected: false }), track("8", { selected: false })] });
  await h.act(() => second({ offsetSec: 3, ratio: 1, confidence: 1 }));
  expect(addSubtitle).not.toHaveBeenCalled();
  await h.unmount();
});

it("leaves subtitles inside the file and torrents alone", async () => {
  await (await start([track("7", { external: false })])).unmount();
  await (await start([track("7")], { url: "http://127.0.0.1:5000/stream/abc/0" })).unmount();
  expect(wait.times).toBe(0);
});
