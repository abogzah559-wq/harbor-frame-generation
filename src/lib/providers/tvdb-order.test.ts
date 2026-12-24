import { describe, expect, it, vi } from "vitest";
import { fetchTvdbOrderBySeriesId, seasonName } from "./tvdb-order";
import { tvdbEpisodesByType, tvdbSeasonNames, type TvdbEpisode } from "./tvdb";

vi.mock("./tvdb", () => ({ tvdbEpisodesByType: vi.fn(), tvdbSeasonNames: vi.fn(), tvdbSeriesByRemote: vi.fn() }));
const ep = (id: number, seasonNumber: number, number: number) => ({ id, seasonNumber, number, name: `E${id}` }) as TvdbEpisode;

describe("the name of a season of TheTVDB", () => {
  it("is its number, and what it is called where that says more", () => {
    expect(["Season 2", "season", "2", "", undefined].map((n) => seasonName(2, n))).toEqual(Array(5).fill("الموسم 2"));
    expect(seasonName(4, "The Final Season")).toBe("الموسم 4 · The Final Season");
    expect(seasonName(0, "Specials")).toBe("حلقات خاصة");
  });
});

describe("the order of TheTVDB", () => {
  it("has each episode once, sorted", async () => {
    vi.mocked(tvdbSeasonNames).mockResolvedValue(new Map());
    vi.mocked(tvdbEpisodesByType).mockResolvedValue([ep(3, 1, 3), ep(1, 1, 1), ep(2, 1, 2), ep(1, 1, 1), ep(4, 2, 1)]);
    const order = await fetchTvdbOrderBySeriesId("key", 1, "aired");
    expect(order?.bySeason.get(1)?.map((e) => e.episodeNumber)).toEqual([1, 2, 3]);
    expect(order?.seasons.map((s) => [s.name, s.episodeCount])).toEqual([["الموسم 1", 3], ["الموسم 2", 1]]);
  });
});
