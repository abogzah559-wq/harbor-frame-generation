import { beforeEach, describe, expect, it } from "vitest";
import type { PlayEpisode } from "@/lib/view";
import { episodeAt, otherEpisode, playedEpisodes, reachedEpisodes, startInDouble } from "./double-episode";
import { identityOf, isFileOfAnother, plainUrl, rememberPlayedEpisode, sameFile, type PlayedEpisode } from "./episode-identity";

const HASH = "0e1efaf5".repeat(5);
const pack = (fileIdx: number, fileName: string) => identityOf({ infoHash: HASH.toUpperCase(), fileIdx, fileName, fileSize: 9 }, `http://127.0.0.1:11471/${HASH}/${fileIdx}`);

describe("one file or two", () => {
  it("in a pack goes by the file, not by the pack", () => {
    expect(sameFile(pack(3, "S05/a.mkv"), pack(3, "S05/a.mkv"))).toBe(true);
    expect(sameFile(pack(3, "S05/a.mkv"), pack(4, "S05/b.mkv"))).toBe(false);
    expect(sameFile({ infoHash: HASH, fileIdx: 1 }, { infoHash: HASH, fileIdx: 1 })).toBe(true);
    expect(sameFile({ infoHash: HASH, fileIdx: 1 }, { infoHash: HASH })).toBeNull();
  });

  it("a link made anew every time is known by its file", () => {
    const link = (token: string) => ({ url: plainUrl(`https://cdn.example/dl/file.mkv?token=${token}&expires=17&file=3`) });
    expect(sameFile(link("one"), link("two"))).toBe(true);
    expect(sameFile(link("one"), { url: plainUrl("https://cdn.example/dl/file.mkv?token=one&file=4") })).toBeNull();
    // Another address, the same bytes and the same length.
    expect(sameFile({ url: "a", bytes: 700_000_001, durationSec: 1324.6 }, { url: "b", bytes: 700_000_001, durationSec: 1324.62 })).toBe(true);
    expect(sameFile({ url: "a", bytes: 700_000_001, durationSec: 1324.6 }, { url: "a", bytes: 700_000_002, durationSec: 1324.6 })).toBe(false);
    expect(sameFile({ name: "x/Show.mkv", size: 5 }, { name: "Show.mkv", size: 5 })).toBe(true);
    expect(sameFile({}, {})).toBeNull();
  });
});

describe("the file of another episode", () => {
  const first: PlayedEpisode = { metaId: "tt1", season: 5, episode: 1, covers: [1], file: pack(3, "a.mkv"), ref: null };
  beforeEach(() => rememberPlayedEpisode(first));
  const at = (episode: number, metaId = "tt1") => ({ metaId, season: 5, episode });

  it("is turned down for the next one", () => {
    expect(isFileOfAnother(at(2), pack(3, "a.mkv"))).toBe(true);
    expect(isFileOfAnother(at(2), pack(4, "b.mkv"))).toBe(false);
  });
  it("is right for the same one, for the other half, and in another show", () => {
    expect(isFileOfAnother(at(1), pack(3, "a.mkv"))).toBe(false);
    expect(isFileOfAnother(at(2), pack(3, "a.mkv"), { ...first, covers: [1, 2] })).toBe(false);
    expect(isFileOfAnother(at(2, "tt2"), pack(3, "a.mkv"))).toBe(false);
    expect(isFileOfAnother(at(2), pack(3, "a.mkv"), null)).toBe(false);
  });
});

describe("two episodes in one file", () => {
  const episode: PlayEpisode = { season: 4, episode: 1, name: "Fun Run", videoId: "tt0386676:4:1", imdbSeason: 4, imdbEpisode: 3 };

  it("are both watched, each under its own number", () => {
    expect(playedEpisodes({ episode, covers: [1, 2] }).map((e) => [e.episode, e.imdbEpisode, e.videoId, e.name])).toEqual([
      [1, 3, "tt0386676:4:1", "Fun Run"],
      [2, 4, "tt0386676:4:2", undefined],
    ]);
    expect(playedEpisodes({ episode })).toEqual([episode]);
    expect(playedEpisodes({})).toEqual([]);
    expect(otherEpisode({ season: 1, episode: 12, kitsuStreamId: "kitsu:7:12" }, 13).kitsuStreamId).toBe("kitsu:7:13");
  });

  it("have the place that the file came to", () => {
    expect(reachedEpisodes(1, [1, 2], 600, 2600)).toEqual([1]);
    expect(reachedEpisodes(1, [1, 2], 1400, 2600)).toEqual([1, 2]);
    expect(reachedEpisodes(2, [1, 2], 600, 2600)).toEqual([1, 2]);
    expect(reachedEpisodes(5, undefined, 600, 2600)).toEqual([5]);
    expect(episodeAt({ episode, covers: [1, 2] }, 600, 2600)?.episode).toBe(1);
    expect(episodeAt({ episode, covers: [1, 2] }, 1400, 2600)?.episode).toBe(2);
    expect(episodeAt({ episode }, 1400, 2600)).toBe(episode);
  });

  it("the second starts at the chapter near the middle, and nowhere else", () => {
    const chapters = (...at: number[]) => at.map((startSec) => ({ title: "", startSec }));
    expect(startInDouble(2, [1, 2], chapters(0, 300, 1290, 2000), 2600)).toBe(1290);
    expect(startInDouble(1, [1, 2], chapters(0, 300, 1290, 2000), 2600)).toBeNull();
    expect(startInDouble(2, [1, 2], [], 2600)).toBeNull();
    expect(startInDouble(2, [1, 2], chapters(0, 200, 2500), 2600)).toBeNull();
    expect(startInDouble(2, undefined, chapters(0, 1290), 2600)).toBeNull();
  });
});
