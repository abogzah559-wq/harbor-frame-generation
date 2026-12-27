// "Next" stays with the release that plays: its pack at once, then its like, then the rest.
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlayedEpisode } from "@/lib/streams/episode-identity";
import { packGoesOn, releaseDistance } from "@/lib/streams/same-release";
import type { ScoredStream } from "@/lib/streams/types";
import { renderHook } from "@/lib/testing/render-hook";
import { streamRefOf } from "./picker-utils";
import { useAutoCandidates } from "./use-auto-candidates";
import { useAutoFire } from "./use-auto-fire";

vi.mock("@/lib/dead-streams", () => ({ isStreamDead: () => false }));

const HASH = "a".repeat(40);
const OTHER = "b".repeat(40);
const stream = (id: string, more: Partial<ScoredStream>) =>
  ({ addonId: "torrentio", addonName: "Torrentio", title: id, cached: { rd: true }, inLibrary: {}, audioLanguages: [], audio: { codec: "Other", channels: 2 }, resolution: "1080p", releaseGroupNormalized: null, size: 2e9, seasonPack: false, ...more }) as unknown as ScoredStream;
const named = (id: string, filename: string, more: Partial<ScoredStream> = {}) => stream(id, { ...more, behaviorHints: { filename, ...more.behaviorHints } });

const first = named("first", "Show.S01E01.1080p-GRP.mkv", { infoHash: HASH, fileIdx: 0, releaseGroupNormalized: "grp", behaviorHints: { bingeGroup: "torrentio|1080p|GRP" } });
const before = (more: Partial<PlayedEpisode> = {}): PlayedEpisode => ({
  metaId: "tt1",
  season: 1,
  episode: 1,
  covers: [1],
  file: {},
  ref: streamRefOf(first, { url: "x", fileIdx: 0 }),
  stream: first,
  packFiles: 1,
  ...more,
});
const best = named("best", "Show.S01E02.2160p-BIG.mkv", { infoHash: OTHER, addonId: "comet", resolution: "4K" });
const group = named("group", "Show.S01E02.1080p-GRP.mkv", { url: "https://x.example/2", infoHash: undefined, releaseGroupNormalized: "grp" });
const binge = named("binge", "Show.S01E02.720p.mkv", { infoHash: "c".repeat(40), resolution: "720p", behaviorHints: { bingeGroup: "torrentio|1080p|GRP" } });
const samePack = named("same pack", "Show.S01E02.1080p-GRP.mkv", { infoHash: HASH.toUpperCase(), fileIdx: 1 });
const wrong = named("wrong", "Show.S01E05.1080p-GRP.mkv", { url: "https://x.example/5", releaseGroupNormalized: "grp" });

const hint = { season: 1, episode: 2 };
const isCached = (s: ScoredStream) => s.cached.rd === true;
const base = { previousPlayback: null, sourceEntry: null, isCached, addons: null, hasStrongAddon: false, isTorrentioStream: () => false, preferredLangs: [], hint };
const order = async (all: ScoredStream[] | null, more: Partial<Parameters<typeof useAutoCandidates>[0]> = {}) => {
  const h = await renderHook(useAutoCandidates, { ...base, filteredPicker: all && { all, primary: all[0] }, ...more });
  return h.result.current.map((s) => (s.goesOn ? "the pack" : s.title));
};

describe("the order of the sources", () => {
  const all = [best, group, wrong, binge, samePack];

  it("is as before when nothing goes on, without the other episodes", async () => {
    expect(await order(all)).toEqual(["best", "group", "binge", "same pack"]);
  });

  it("is the same pack, the same releases, the same group, then the rest", async () => {
    expect(await order(all, { before: before() })).toEqual(["same pack", "binge", "group", "best"]);
    expect([samePack, binge, group, best].map((s) => releaseDistance(s, before()))).toEqual([0, 1, 2, 3]);
    expect(await order(all, { before: before({ packFiles: 12 }) })).toEqual(["the pack", "same pack", "binge", "group", "best"]);
  });

  it("the pack comes before any addon has answered", async () => {
    expect(await order(null, { before: before({ packFiles: 12 }) })).toEqual(["the pack"]);
    expect(await order(null, { before: before() })).toEqual([]);
    expect(await order(null)).toEqual([]);
  });

  it("a source kept for the season stays first, and a room goes by its host", async () => {
    const kept = { infoHash: OTHER, addonId: "comet", savedAt: 1, resolution: "4K" };
    expect((await order(all, { before: before(), sourceEntry: kept, sourceLocked: true }))[0]).toBe("best");
    // The pack that plays was asked before the addons answered: it keeps its place, and the kept source is next.
    expect((await order(all, { before: before({ packFiles: 12 }), sourceEntry: kept, sourceLocked: true })).slice(0, 2)).toEqual(["the pack", "best"]);
    expect((await order(all, { before: before({ packFiles: 12 }), hostSource: { infoHash: OTHER } as never }))[0]).toBe("best");
  });

  it("the pack carries nothing of the episode before", () => {
    const pack = packGoesOn(before({ packFiles: 12 }))!;
    expect(pack).toMatchObject({ infoHash: HASH, goesOn: true, size: null });
    expect([pack.url, pack.fileIdx, pack.title, pack.behaviorHints?.filename]).toEqual([undefined, undefined, undefined, undefined]);
    const ref = streamRefOf(pack, { url: "x", fileIdx: 1, chosen: { how: "name", name: "S01/Show.S01E02.1080p-GRP.mkv", size: 5, videos: 12 } });
    expect(ref).toMatchObject({ fileIdx: 1, title: "Show.S01E02.1080p-GRP", fileName: "S01/Show.S01E02.1080p-GRP.mkv", sure: true });
  });
});

describe("the start on its own", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const onPlay = vi.fn();
  type P = { candidates: ScoredStream[]; idx?: number; attempt?: number; done?: boolean; firstResultAt?: number | null; before?: PlayedEpisode | null };
  const setAutoExhausted = vi.fn();
  const fire = ({ candidates, idx = 0, attempt, done = false, firstResultAt = null, before = null }: P) => {
    const autoFiredRef = useRef(false);
    const [settled, setAutoSettleReady] = useState(false);
    useAutoFire({ autoActive: true, attempt, autoCandidates: candidates, resolving: null, autoAttemptIdx: idx, autoSettleReady: settled, pipelineDone: done, firstResultAt, isCached, p2pAutoConsent: false, preferredLangs: [], hasStrongAddon: false, isTorrentioStream: () => false, hint, before, setAutoExhausted, autoFiredRef, setAutoSettleReady, setAutoCancelled: () => {}, onPlay });
    return autoFiredRef;
  };
  const pack = packGoesOn(before({ packFiles: 12 }))!;
  beforeEach(() => {
    onPlay.mockClear();
    setAutoExhausted.mockClear();
  });

  it("does not wait with the pack that plays", async () => {
    await renderHook(fire, { candidates: [pack], before: before({ packFiles: 12 }) });
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onPlay.mock.calls[0][0]).toBe(pack);
  });

  it("nor with the same pack from an addon, but with any other", async () => {
    await renderHook(fire, { candidates: [samePack, best], before: before() });
    expect(onPlay.mock.calls.map((c) => c[0])).toEqual([samePack]);
    onPlay.mockClear();
    const h = await renderHook(fire, { candidates: [best], firstResultAt: performance.now() });
    expect(onPlay).not.toHaveBeenCalled();
    await h.act(() => vi.advanceTimersByTimeAsync(1600));
    expect(onPlay.mock.calls.map((c) => c[0])).toEqual([best]);
  });

  it("takes one that is surely right soon after a pack that does not have it", async () => {
    const p: P = { candidates: [pack, { ...best, name: "⚡ Comet" } as ScoredStream], before: before({ packFiles: 12 }), firstResultAt: performance.now() };
    const h = await renderHook(fire, p);
    expect(onPlay).toHaveBeenCalledTimes(1);
    h.result.current.current = false;
    await h.rerender({ ...p, idx: 1 });
    await h.act(() => vi.advanceTimersByTimeAsync(450));
    expect(onPlay).toHaveBeenCalledTimes(2);
    expect(onPlay.mock.calls[1][0].name).toBe("⚡ Comet");
  });

  it("waits for the others after a pack that does not have it, and gives up with none", async () => {
    for (const more of [{ idx: 1 }, { attempt: 1 }]) {
      onPlay.mockClear();
      const p: P = { candidates: [pack], before: before({ packFiles: 12 }), ...more };
      const h = await renderHook(fire, p);
      expect(onPlay).not.toHaveBeenCalled();
      await h.rerender({ ...p, candidates: [pack, best], firstResultAt: performance.now() });
      expect(onPlay).not.toHaveBeenCalled();
      await h.rerender({ ...p, candidates: [pack, best, group], done: true });
      expect(onPlay.mock.calls.map((c) => c[0])).toEqual([best]);
    }
    onPlay.mockClear();
    await renderHook(fire, { candidates: [pack], idx: 1, done: true });
    expect(onPlay).not.toHaveBeenCalled();
    expect(setAutoExhausted).toHaveBeenCalledWith(true);
  });
});
