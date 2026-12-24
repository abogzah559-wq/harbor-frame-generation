import { describe, expect, it, vi } from "vitest";
import type { Meta } from "./cinemeta";
import type { KitsuEpisode } from "./providers/kitsu";
import { fetchEntryEpisodes } from "./providers/anime-franchise-episodes";
import { seasonsAround } from "./providers/anime-next-season";
import { fetchAdjacentEpisodes, fetchEpisodeList } from "./series-episodes";

vi.mock("./providers/anime-franchise-episodes", () => ({ fetchEntryEpisodes: vi.fn() }));
vi.mock("./providers/anime-next-season", () => ({ seasonsAround: vi.fn() }));
vi.mock("./providers/anizip", () => ({ aniZipByKitsu: async () => null }));

const season = (id: number, name: string): Meta => ({ id: `kitsu:${id}`, type: "series", name });
const FIRST = season(1, "Show");
const SECOND = season(2, "Show 2");
const counts: Record<number, number> = { 1: 3, 2: 2 };

vi.mocked(fetchEntryEpisodes).mockImplementation(async (id) =>
  Array.from({ length: counts[id] ?? 0 }, (_, i) => ({ id: i + 1, number: i + 1, seasonNumber: 1, title: `${id}.${i + 1}`, streamId: `kitsu:${id}:${i + 1}`, airdate: `2020-01-0${i + 1}` }) as KitsuEpisode),
);
vi.mocked(seasonsAround).mockImplementation(async (id) =>
  id === 1 ? { before: [], after: [SECOND] } : { before: [FIRST], after: [] },
);

const around = async (meta: Meta, episode: number, kitsuStreamId?: string) => {
  const { prev, next } = await fetchAdjacentEpisodes(meta, { season: 1, episode }, { tmdbKey: "", kitsuStreamId });
  return [prev, next].map((e) => e && [e.meta?.id, e.kitsuStreamId]);
};

describe("the episode after this one", () => {
  it("is in the same season while there is one, and nothing else is asked", async () => {
    expect(await around(FIRST, 2)).toEqual([[undefined, "kitsu:1:1"], [undefined, "kitsu:1:3"]]);
    expect(seasonsAround).not.toHaveBeenCalled();
  });

  it("is the first of the next season, with its own title", async () => {
    expect(await around(FIRST, 3)).toEqual([[undefined, "kitsu:1:2"], ["kitsu:2", "kitsu:2:1"]]);
    expect(await around(SECOND, 1)).toEqual([["kitsu:1", "kitsu:1:3"], [undefined, "kitsu:2:2"]]);
  });

  it("goes on the same way on the page of the show", async () => {
    const show: Meta = { id: "tt2560140", type: "series", name: "Show" };
    expect(await around(show, 3, "kitsu:1:3")).toEqual([[undefined, "kitsu:1:2"], ["kitsu:2", "kitsu:2:1"]]);
  });

  it("is none after the last season, nor for an episode that is not there", async () => {
    expect((await around(SECOND, 2))[1]).toBeNull();
    expect(await around(FIRST, 9)).toEqual([null, null]);
  });

  it("has the names of the page", async () => {
    expect((await fetchEpisodeList(SECOND, { tmdbKey: "" })).map((e) => e.name)).toEqual(["2.1", "2.2"]);
  });
});
