import { beforeEach, describe, expect, it, vi } from "vitest";
import { anilistFamily, type AnilistFranchiseNode } from "@/lib/anilist/relations";
import type { Link } from "@/lib/anime-franchise";
import { animeLinks } from "@/lib/providers/anime-links";
import { kitsuOfAnilist, kitsuRelated, type KitsuAnimeDetail, type KitsuRelated } from "@/lib/providers/kitsu";
import { buildFranchise, lastSeason, placeLabel } from "./anime-franchise";

vi.mock("@/lib/anilist/relations", () => ({ anilistFamily: vi.fn() }));
vi.mock("@/lib/providers/anime-links", () => ({ animeLinks: vi.fn() }));
vi.mock("@/lib/providers/anime-mapping", () => ({ kitsuToAnilist: async () => 1 }));
vi.mock("@/lib/providers/kitsu", async (load) => ({ ...(await load<object>()), kitsuRelated: vi.fn(), kitsuOfAnilist: vi.fn() }));

const page = { id: 10, title: "Show", subtype: "TV", startDate: "2013-04-07", year: "2013", episodeCount: 25, episodeLength: 24 } as KitsuAnimeDetail;
const node = (id: number, english: string, startDate: string, more: Partial<AnilistFranchiseNode> = {}): AnilistFranchiseNode => ({
  id, english, name: english, startDate, year: Number(startDate.slice(0, 4)), format: "TV", episodes: 12, minutes: 24, upcoming: false, adult: false, ...more,
});

beforeEach(() => {
  vi.mocked(animeLinks).mockReset().mockRejectedValue(new Error("away"));
  vi.mocked(kitsuOfAnilist).mockReset().mockResolvedValue(undefined);
  vi.mocked(kitsuRelated).mockReset().mockResolvedValue([]);
});

describe("the seasons of an anime page", () => {
  it("are told apart by their id: one title for each, whatever it is called", async () => {
    const links = new Map<number, Link[]>([[1, [{ relation: "SEQUEL", to: 2 }]], [2, [{ relation: "PREQUEL", to: 1 }, { relation: "SEQUEL", to: 3 }]], [3, []]]);
    vi.mocked(anilistFamily).mockResolvedValue({
      works: [node(1, "Show!", "2013-04-07"), node(2, "Show Season 2", "2017-04-01"), node(3, "Show Final Season", "2020-12-07", { upcoming: true })],
      linksOf: (id) => links.get(id),
    });
    vi.mocked(animeLinks).mockImplementation(async (id) => ({ ids: [id], kitsu: { "anilist:1": 10, "anilist:2": 20 }[id], isShow: true }));
    vi.mocked(kitsuOfAnilist).mockImplementation(async (id) => (id === 3 ? 30 : undefined));
    const list = await buildFranchise(10, page);
    expect(list.map((f) => [f.meta.id, f.meta.name, placeLabel(f.place, lastSeason(list))])).toEqual([
      ["kitsu:10", "Show", "الموسم 1 من 3"],
      ["kitsu:20", "Show Season 2", "الموسم 2 من 3"],
      ["kitsu:30", "Show Final Season", "الموسم الأخير"],
    ]);
    expect(list.map((f) => [f.isCurrent, f.isUpcoming])).toEqual([[true, false], [false, false], [false, true]]);
  });

  it("come from Kitsu when AniList does not answer", async () => {
    vi.mocked(anilistFamily).mockRejectedValue(new Error("HTTP 429"));
    const related = (role: string, id: number, name: string, startDate: string, subtype = "TV"): KitsuRelated => ({
      role, meta: { id: `kitsu:${id}`, type: subtype === "movie" ? "movie" : "series", name }, subtype, startDate, episodeCount: subtype === "movie" ? 1 : 12, episodeLength: 24,
    });
    const known: Record<number, KitsuRelated[]> = {
      10: [related("sequel", 20, "Show Season 2", "2017-04-01"), related("side_story", 40, "Show the Movie", "2015-01-01", "movie")],
      20: [related("prequel", 10, "Show", "2013-04-07"), related("sequel", 21, "Show Season 2 Part 2", "2018-01-01")],
    };
    vi.mocked(kitsuRelated).mockImplementation(async (id) => known[id] ?? []);
    const list = await buildFranchise(10, page);
    expect(list.map((f) => [f.meta.id, placeLabel(f.place)])).toEqual([
      ["kitsu:10", "الموسم 1"],
      ["kitsu:20", "الموسم 2 · الجزء 1"],
      ["kitsu:21", "الموسم 2 · الجزء 2"],
      ["kitsu:40", "فيلم"],
    ]);
  });
});
