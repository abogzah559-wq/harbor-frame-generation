// A source for an episode is opened only when it is that episode, on every way it can take.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DebridStore } from "@/lib/debrid/types";
import { S4_DOUBLES } from "./__fixtures__/episode-packs";
import { EPISODE_NOT_FOUND, pickPackFile, type EpisodeHint } from "./episode-file";
import { resolveStream, resolveViaDebrids } from "./resolve";
import type { ScoredStream } from "./types";

const HASH = "a".repeat(40);
const engine = vi.hoisted(() => ({ files: [] as Array<{ idx: number; name: string; path?: string; length: number }>, chosen: [] as number[], on: true }));
vi.mock("@/lib/safe-fetch", () => ({ safeFetch: async () => new Response(null, { status: 200, headers: { "content-type": "video/x-matroska", "content-length": "900000000" } }) }));
vi.mock("@/lib/torrent/local-engine", () => ({
  lastEngineAddError: () => null,
  torrentEngineAdd: async () => ({ info_hash: HASH, stream_base: "http://127.0.0.1:1", files: engine.files }),
  torrentEngineSelect: async (_h: string, i: number) => void engine.chosen.push(i),
}));
vi.mock("@/lib/torrent/full-download", () => ({ fullDownloadEnabled: () => false, startFullDownload: () => {} }));
vi.mock("@/lib/torrent/stremio-stream", () => ({ directTorrentEnabled: () => true, engineP2pEligible: () => true, localTorrentAllowed: () => engine.on, trackersFromSources: () => [] }));

const files = S4_DOUBLES.files.map((name, i) => ({ name, size: 1e9 + (name.includes("E18E19") ? 1e9 : i) }));
const debrid = (slug: "rd" | "tb") => {
  const playableUrl = vi.fn(async (_m: string, fileIdx: number | undefined, _s: AbortSignal, hint?: EpisodeHint) => {
    const pick = pickPackFile(files, hint, { fileIdx, inOrder: true });
    if (!pick) return { ok: false as const, code: EPISODE_NOT_FOUND, status: 0 };
    return { ok: true as const, data: { url: `https://${slug}.example/${pick.index}`, filename: files[pick.index].name, filesize: files[pick.index].size, episodes: pick.episodes, chosen: pick.chosen } };
  });
  return { slug, name: slug, playableUrl } as unknown as DebridStore & { playableUrl: typeof playableUrl };
};
const stream = (more: Partial<ScoredStream>) => ({ addonId: "a", addonName: "Addon", cached: { rd: true, tb: true }, size: null, ...more }) as unknown as ScoredStream;
const ask = (s: ScoredStream, episode: number, debrids: DebridStore[] = [], more: Partial<EpisodeHint> = {}, forceP2p = false) =>
  resolveStream(s, debrids, new AbortController().signal, true, forceP2p, { season: 4, episode, ...more });

beforeEach(() => {
  engine.chosen.length = 0;
  engine.on = true;
  engine.files = files.map((f, i) => ({ idx: i, name: f.name, path: `pack/${f.name}`, length: f.size }));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("a link of an addon", () => {
  const link = (filename: string) => stream({ url: "https://cdn.example/a.mkv", behaviorHints: { filename } });
  it("of another episode is turned down, unless the viewer picked it", async () => {
    expect(await ask(link("The.Office.S04E05.mkv"), 6)).toMatchObject({ ok: false, code: EPISODE_NOT_FOUND });
    expect(await ask(link("The.Office.S04E05.mkv"), 6, [], { byHand: true })).toMatchObject({ ok: true, via: "direct" });
  });
  it("of the episode, of two, and with a name that does not say plays", async () => {
    expect(await ask(link("The.Office.S04E06.mkv"), 6)).toMatchObject({ ok: true, data: { episodes: [6] } });
    expect(await ask(link("The.Office.S04E05E06.mkv"), 6)).toMatchObject({ ok: true, data: { episodes: [5, 6] } });
    const r = await ask(link("video.mkv"), 6);
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.data.episodes).toBeUndefined();
  });
});

describe("a pack", () => {
  it("gives the file of the episode, whatever index the addon has", async () => {
    const r = await ask(stream({ infoHash: HASH, fileIdx: 13 }), 13, [debrid("rd")]);
    expect(r).toMatchObject({ ok: true, via: "rd", data: { chosen: { how: "name", videos: 14 }, filename: expect.stringContaining("S04E13") } });
  });

  it("without the episode is not asked for again at the next service, nor in the engine", async () => {
    const [rd, tb] = [debrid("rd"), debrid("tb")];
    expect(await ask(stream({ infoHash: HASH }), 25, [rd, tb])).toMatchObject({ ok: false, code: EPISODE_NOT_FOUND });
    expect(rd.playableUrl).toHaveBeenCalledTimes(1);
    expect(tb.playableUrl).not.toHaveBeenCalled();
    expect(engine.chosen).toEqual([]);
  });

  it("in the engine: the same choice, and never the largest for one that is not there", async () => {
    expect(await ask(stream({ infoHash: HASH, fileIdx: 0 }), 6, [], {}, true)).toMatchObject({ ok: true, via: "p2p", data: { fileIdx: 2, episodes: [5, 6] } });
    expect(await ask(stream({ infoHash: HASH }), 25)).toMatchObject({ ok: false, code: EPISODE_NOT_FOUND });
    expect(engine.chosen).toEqual([2]);
  });

  it("opened again after a failure goes by the same rules", async () => {
    const rd = debrid("rd");
    const again = (episode: number) => resolveViaDebrids(HASH, 3, { rd: true }, [rd], new AbortController().signal, false, {}, { season: 4, episode });
    expect(await again(10)).toMatchObject({ ok: true, data: { filename: expect.stringContaining("S04E10") } });
    expect(await again(25)).toMatchObject({ ok: false, code: EPISODE_NOT_FOUND });
  });
});

it("a film is still the file the addon means, else the largest", async () => {
  engine.files = [{ idx: 0, name: "Extras.mkv", length: 5e8 }, { idx: 1, name: "Film.1080p.mkv", length: 8e9 }, { idx: 2, name: "Film.720p.mkv", length: 2e9 }];
  const film = (more: Partial<ScoredStream>) => resolveStream(stream({ infoHash: HASH, ...more }), [], new AbortController().signal, true);
  expect(await film({})).toMatchObject({ ok: true, data: { fileIdx: 1 } });
  expect(await film({ fileIdx: 2 })).toMatchObject({ ok: true, data: { fileIdx: 2 } });
  expect(await film({ behaviorHints: { filename: "Film.720p.mkv" } })).toMatchObject({ ok: true, data: { fileIdx: 2 } });
});
