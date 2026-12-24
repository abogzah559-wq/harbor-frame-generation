import { describe, expect, it, vi } from "vitest";
import { anilistRequest } from "@/lib/anilist/client";
import { anilistCast, anilistDetails } from "./anime-detail-anilist";

vi.mock("@/lib/anilist/client", () => ({ anilistRequest: vi.fn() }));
vi.mock("./anime-mapping", () => ({ kitsuToAnilist: async () => 154587 }));
vi.mock("./anime-franchise", () => ({ franchiseOfAnilist: async () => [] }));
vi.mock("./anizip", async (load) => ({
  ...(await load<object>()),
  aniZipByAnilist: async () => ({ episodes: { "1": { episodeNumber: 1, titles: { en: "To the East" }, image: "/1.jpg" } } }),
}));

const characters = {
  edges: [
    { role: "MAIN", node: { id: 7, name: { full: "Johnny Joestar" }, image: { large: "/j.jpg" } }, voiceActors: [{ name: { full: "Shougo Sakata" } }] },
    { role: "SUPPORTING", node: { id: 8, name: { full: "Horse" }, image: null }, voiceActors: [] },
  ],
};

describe("an anime only AniList knows", () => {
  it("has a page with its episodes", async () => {
    vi.mocked(anilistRequest).mockResolvedValue({
      Media: { format: "ONA", episodes: 3, duration: 24, averageScore: 88, genres: ["Action"], description: "A race.<br>(Source: X)", title: { english: "2nd STAGE", romaji: null }, startDate: { year: 2026, month: 9, day: null }, characters },
    });
    const page = await anilistDetails({ id: "anilist:210482", type: "series", name: "?" });
    expect(page?.canonicalId).toBe("anilist:210482");
    expect(page?.detail).toMatchObject({ kind: "tv", title: "2nd STAGE", overview: "A race.", rating: "8.8", firstAirDate: "2026-09-01", numberOfEpisodes: 3 });
    expect((await page!.episodes).map((e) => [e.number, e.title, e.thumbnail])).toEqual([[1, "To the East", "/1.jpg"], [2, "الحلقة 2", null], [3, "الحلقة 3", null]]);
  });

  it("is none for any other id", async () => {
    expect(await anilistDetails({ id: "mal:1", type: "series", name: "?" })).toBeNull();
  });

  it("gives its characters to a page where Kitsu has none", async () => {
    vi.mocked(anilistRequest).mockResolvedValue({ Media: { characters } });
    expect((await anilistCast(1)).map((c) => [c.id, c.name, c.character])).toEqual([[-7, "جوني جوستار", "بصوت شوغو ساكاتا"], [-8, "Horse", "شخصية مساندة"]]);
  });
});
