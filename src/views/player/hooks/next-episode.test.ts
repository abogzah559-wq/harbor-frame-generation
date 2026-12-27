// "Next" in the player: right after an episode opens, twice in a row, and when the source is wrong.
import { useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { fetchAdjacentEpisodes } from "@/lib/series-episodes";
import type { Settings } from "@/lib/settings";
import { lastPlayedEpisode, rememberPlayedEpisode } from "@/lib/streams/episode-identity";
import { renderHook } from "@/lib/testing/render-hook";
import type { PlayEpisode, PlayerSrc } from "@/lib/view";
import { useEpisodeGuard } from "./use-episode-guard";
import { useEpisodeNavigation } from "./use-episode-navigation";
import { useSecondHalf } from "./use-second-half";

vi.mock("@/lib/series-episodes", () => ({ fetchAdjacentEpisodes: vi.fn() }));
vi.mock("@/lib/local-library", () => ({ findLocalEpisode: () => null, localShowEpisodes: () => [] }));
vi.mock("@/views/library/local-tab/show-group", () => ({ localPlayerSrc: () => null }));
vi.mock("@/lib/playback-history", () => ({ clearPlayback: vi.fn() }));
vi.mock("@/lib/i18n", async (original) => ({ ...(await original<object>()), useT: () => (k: string, v?: Record<string, unknown>) => k.replace("{n}", String(v?.n)) }));

const HASH = "a".repeat(40);
const meta = { id: "tt1", type: "series", name: "Show" } as PlayerSrc["meta"];
const src = (episode: number, more: Partial<PlayerSrc> = {}): PlayerSrc => ({
  meta,
  episode: { season: 1, episode, name: `n${episode}` },
  url: `https://a.example/${episode}`,
  title: "",
  autoFired: true,
  streamRef: { infoHash: HASH, fileIdx: episode, fileName: `f${episode}.mkv` },
  ...more,
});
const ep = (episode: number): PlayEpisode => ({ season: 1, episode });
const openPicker = vi.fn();

describe("next and previous", () => {
  const answers: Array<() => void> = [];
  beforeEach(() => {
    openPicker.mockClear();
    answers.length = 0;
    vi.mocked(fetchAdjacentEpisodes).mockImplementation(
      (_m, at) => new Promise((done) => answers.push(() => done({ prev: at.episode > 1 ? ep(at.episode - 1) : null, next: ep(Math.max(at.episode, ...(at.covers ?? [])) + 1) }))),
    );
  });
  const navigate = (p: { src: PlayerSrc; covers?: number[] }) =>
    useEpisodeNavigation({ ...p, settings: { tmdbKey: "" } as Settings, debrids: [], authKey: null, inRoom: false, isHost: false, sendInvite: () => {}, claimHost: () => {}, replacePlayerSrc: () => {}, openPicker });

  it("are those of the episode that plays, and none until they are known", async () => {
    const h = await renderHook(navigate, { src: src(1) });
    expect(h.result.current.adjacent).toEqual({ prev: null, next: null });
    await h.act(() => answers[0]());
    expect(h.result.current.adjacent.next?.episode).toBe(2);
    // The next one opens in the same player: "next" is not the episode that plays now.
    await h.rerender({ src: src(2) });
    expect(h.result.current.adjacent).toEqual({ prev: null, next: null });
    await h.act(() => answers.at(-1)!());
    expect(h.result.current.adjacent.next?.episode).toBe(3);
  });

  it("an answer for the episode before comes too late", async () => {
    const h = await renderHook(navigate, { src: src(1) });
    await h.rerender({ src: src(2) });
    await h.act(() => answers[0]());
    expect(h.result.current.adjacent.next).toBeNull();
  });

  it("goes past both halves of a double, and again when the source is changed", async () => {
    const h = await renderHook(navigate, { src: src(1), covers: [1, 2] as number[] | undefined });
    await h.act(() => answers.at(-1)!());
    expect(h.result.current.adjacent.next?.episode).toBe(3);
    await h.rerender({ src: src(1), covers: undefined });
    await h.act(() => answers.at(-1)!());
    expect(h.result.current.adjacent.next?.episode).toBe(2);
  });

  it("does not open the one that plays, nor two for two presses", async () => {
    const h = await renderHook(navigate, { src: src(1), covers: [1, 2] });
    await h.act(() => h.result.current.goToEpisode(ep(1)));
    await h.act(() => h.result.current.goToEpisode(ep(2)));
    expect(openPicker).not.toHaveBeenCalled();
    await h.act(() => h.result.current.goToEpisode(ep(3)));
    await h.act(() => h.result.current.goToEpisode(ep(3)));
    expect(openPicker).toHaveBeenCalledTimes(1);
    expect(openPicker).toHaveBeenCalledWith(meta, ep(3), { autoPlay: true, goesOn: true });
  });
});

const snapshot = (more: Partial<PlayerSnapshot>) => ({ status: "playing", durationSec: 0, chapters: [], source: null, ...more }) as unknown as PlayerSnapshot;

describe("the file of the episode before", () => {
  beforeEach(() => {
    openPicker.mockClear();
    rememberPlayedEpisode(null);
  });
  const destroy = vi.fn();
  const guard = (p: { src: PlayerSrc; snap: PlayerSnapshot; guest?: boolean }) => {
    const bridgeRef = useRef<PlayerBridge | null>({ destroy } as unknown as PlayerBridge);
    useEpisodeGuard({ bridgeRef, guest: false, openPicker, ...p });
  };
  const loaded = (bytes: number, durationSec = 1320) => snapshot({ durationSec, fileBytes: bytes });

  it("is left for the next source, three times, then the viewer is asked", async () => {
    const h = await renderHook(guard, { src: src(1), snap: loaded(1000) });
    expect(lastPlayedEpisode()).toMatchObject({ episode: 1, covers: [1], file: { bytes: 1000 } });
    // Another link and no name: only the player can tell.
    const wrong = (attempt?: number) => src(2, { url: `https://b.example/${attempt ?? 0}`, streamRef: { infoHash: null }, attempt });
    await h.rerender({ src: wrong(), snap: snapshot({}) });
    expect(openPicker).not.toHaveBeenCalled();
    await h.rerender({ src: wrong(), snap: loaded(1000) });
    expect(openPicker).toHaveBeenLastCalledWith(meta, wrong().episode, { autoPlay: true, goesOn: true, attempt: 1 });
    expect(destroy).toHaveBeenCalled();
    // What played before is still the first one.
    expect(lastPlayedEpisode()).toMatchObject({ episode: 1 });
    await h.rerender({ src: wrong(1), snap: loaded(1000) });
    expect(openPicker).toHaveBeenLastCalledWith(meta, wrong().episode, { autoPlay: true, goesOn: true, attempt: 2 });
    await h.rerender({ src: wrong(2), snap: loaded(1000) });
    expect(openPicker).toHaveBeenLastCalledWith(meta, wrong().episode, { autoPlay: false });
    expect(openPicker).toHaveBeenCalledTimes(3);
    await h.rerender({ src: src(2), snap: loaded(2000) });
    expect(openPicker).toHaveBeenCalledTimes(3);
    expect(lastPlayedEpisode()).toMatchObject({ episode: 2 });
  });

  it("counts the wrong ones when the size comes after the length", async () => {
    const h = await renderHook(guard, { src: src(1), snap: loaded(1000) });
    for (let i = 0; i < 3; i++) {
      const wrong = src(2, { url: `https://d.example/${i}`, streamRef: { infoHash: null }, attempt: i });
      await h.rerender({ src: wrong, snap: snapshot({}) });
      await h.rerender({ src: wrong, snap: snapshot({ durationSec: 1320, fileBytes: null }) });
      await h.rerender({ src: wrong, snap: loaded(1000) });
    }
    expect(openPicker.mock.calls.map((c) => (c as unknown[])[2])).toEqual([
      { autoPlay: true, goesOn: true, attempt: 1 },
      { autoPlay: true, goesOn: true, attempt: 2 },
      { autoPlay: false },
    ]);
  });

  it("goes on after the ones that did not open before it", async () => {
    const h = await renderHook(guard, { src: src(1), snap: loaded(1000) });
    const wrong = src(2, { url: "https://c.example/1", streamRef: { infoHash: null }, passedOver: 2 });
    await h.rerender({ src: wrong, snap: loaded(1000) });
    // One wrong file is not three, whatever its place in the list.
    expect(openPicker).toHaveBeenLastCalledWith(meta, wrong.episode, { autoPlay: true, goesOn: true, attempt: 3 });
  });

  it.each([
    ["a double that says so", { covers: [1, 2] } as Partial<PlayerSrc>, src(2, { covers: [1, 2] })],
    ["picked by hand", {}, src(2, { autoFired: false, streamRef: { infoHash: HASH, fileIdx: 1, fileName: "f1.mkv" } })],
    ["its name says it is the episode", {}, src(2, { streamRef: { infoHash: HASH, fileIdx: 1, fileName: "f1.mkv", sure: true } })],
    ["another file of the same pack", {}, src(2)],
  ])("is right: %s", async (_name, first, second) => {
    const h = await renderHook(guard, { src: src(1, first), snap: loaded(1000) });
    await h.rerender({ src: second, snap: loaded(second.streamRef?.fileIdx === 1 || (first as Partial<PlayerSrc>).covers ? 1000 : 2000) });
    expect(openPicker).not.toHaveBeenCalled();
    expect(lastPlayedEpisode()).toMatchObject({ episode: 2 });
  });
});

describe("the second half of a double", () => {
  const seek = vi.fn();
  const half = (p: { src: PlayerSrc; snap: PlayerSnapshot }) => {
    const bridgeRef = useRef<PlayerBridge | null>({ seek } as unknown as PlayerBridge);
    return useSecondHalf({ bridgeRef, guest: false, ...p });
  };
  const chapters = [0, 700, 1310, 2000].map((startSec) => ({ title: "", startSec }));
  beforeEach(() => seek.mockClear());

  it("starts at its chapter, once, with a word about it", async () => {
    const h = await renderHook(half, { src: src(2, { covers: [1, 2] }), snap: snapshot({ durationSec: 2600, chapters }) });
    expect(seek.mock.calls).toEqual([[1310]]);
    expect(h.result.current).toBe("Episode 2 starts here");
    await h.rerender({ src: src(2, { covers: [1, 2] }), snap: snapshot({ durationSec: 2600, chapters: [...chapters] }) });
    expect(seek).toHaveBeenCalledTimes(1);
  });
  it("waits for its own file when another one still plays", async () => {
    const before = { source: { url: "https://a.example/3" }, durationSec: 1300, chapters: [0, 60, 640, 1200].map((startSec) => ({ title: "", startSec })) } as Partial<PlayerSnapshot>;
    const h = await renderHook(half, { src: src(3, { url: "https://a.example/3" }), snap: snapshot(before) });
    const double = src(2, { url: "https://a.example/double", covers: [1, 2] });
    await h.rerender({ src: double, snap: snapshot(before) });
    expect(seek).not.toHaveBeenCalled();
    await h.rerender({ src: double, snap: snapshot({ status: "loading" }) });
    await h.rerender({ src: double, snap: snapshot({ durationSec: 2600, chapters, source: { url: "https://a.example/double" } } as Partial<PlayerSnapshot>) });
    expect(seek.mock.calls).toEqual([[1310]]);
  });
  it("waits for the file to open again when both halves are asked for in turn", async () => {
    const at = (episode: number) => src(episode, { url: "/films/double.mkv", covers: [1, 2] });
    const playing = snapshot({ durationSec: 2600, chapters, source: { url: "/films/double.mkv" } } as Partial<PlayerSnapshot>);
    const h = await renderHook(half, { src: at(1), snap: playing });
    await h.rerender({ src: at(2), snap: playing });
    expect(seek).not.toHaveBeenCalled();
    await h.rerender({ src: at(2), snap: snapshot({ durationSec: 2600, chapters, source: { url: "/films/double.mkv" } } as Partial<PlayerSnapshot>) });
    expect(seek.mock.calls).toEqual([[1310]]);
  });
  it("leaves the first half, a file without chapters, and a place that is gone on from", async () => {
    await renderHook(half, { src: src(1, { covers: [1, 2] }), snap: snapshot({ durationSec: 2600, chapters }) });
    await renderHook(half, { src: src(2, { covers: [1, 2] }), snap: snapshot({ durationSec: 2600 }) });
    await renderHook(half, { src: src(2), snap: snapshot({ durationSec: 2600, chapters }) });
    await renderHook(half, { src: src(2, { covers: [1, 2] }), snap: snapshot({ durationSec: 2600, chapters, source: { url: "x", startAtSec: 1800 } }) });
    expect(seek).not.toHaveBeenCalled();
  });
});
