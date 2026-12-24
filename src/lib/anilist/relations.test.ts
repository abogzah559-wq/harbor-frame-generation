import { beforeEach, describe, expect, it, vi } from "vitest";
import { anilistRequest } from "./client";
import { anilistFamily, anilistFranchise } from "./relations";

vi.mock("./client", () => ({ anilistRequest: vi.fn() }));

type Edge = [string, number];
let shows: Record<number, Edge[]> = {};
const work = (id: number) => ({
  id,
  type: id >= 9000 ? "MANGA" : "ANIME",
  format: "TV",
  title: { english: `Work ${id}`, romaji: null, userPreferred: null },
  startDate: { year: 2000 + (id % 10), month: null, day: null },
});
const edges = (id: number, node: (to: number) => unknown) => ({
  relations: { edges: (shows[id] ?? []).map(([relationType, to]) => ({ relationType, node: node(to) })) },
});
const answer = (ids: number[]) => ({
  Page: { media: ids.filter((id) => id in shows).map((id) => ({ ...work(id), ...edges(id, (to) => ({ ...work(to), ...edges(to, (x) => ({ id: x, type: work(x).type })) })) })) },
});

const ask = vi.mocked(anilistRequest);
beforeEach(() => {
  ask.mockReset();
  ask.mockImplementation(async (_, variables) => answer((variables as { ids: number[] }).ids) as never);
});

describe("the relations of an anime at AniList", () => {
  it("are read two steps at a time, and only once", async () => {
    shows = { 11: [["SEQUEL", 12], ["ADAPTATION", 9001]], 12: [["SEQUEL", 13]], 13: [["SEQUEL", 14]], 14: [["SEQUEL", 15]], 15: [] };
    expect((await anilistFamily(11)).works.map((w) => w.id)).toEqual([11, 12, 13, 14, 15]);
    expect(ask).toHaveBeenCalledTimes(3);
    await anilistFamily(13);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("are asked for again after a failure", async () => {
    shows = { 21: [["SEQUEL", 22]], 22: [] };
    ask.mockRejectedValueOnce(new Error("HTTP 429"));
    await expect(anilistFamily(21)).rejects.toThrow();
    expect((await anilistFamily(21)).works).toHaveLength(2);
  });

  it("leave out other tellings for the picture of the series", async () => {
    shows = { 31: [["SEQUEL", 32], ["ALTERNATIVE", 33]], 32: [], 33: [] };
    expect((await anilistFranchise(31)).map((w) => w.id)).toEqual([32]);
    ask.mockRejectedValueOnce(new Error("HTTP 429"));
    await expect(anilistFranchise(41)).rejects.toThrow();
  });
});
