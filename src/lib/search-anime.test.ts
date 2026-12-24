import { beforeEach, expect, it, vi } from "vitest";

const asked: number[][] = [];
let jikan: unknown[] = [];
vi.mock("@/lib/anilist/browse", () => ({
  fetchAnilistByIds: async (ids: number[]) => {
    asked.push(ids);
    return ids.map((id) => ({
      id,
      idMal: id,
      title: { english: `Title ${id}`, romaji: `Taitoru ${id}` },
      coverImage: { extraLarge: `https://pics.test/${id}.jpg` },
      format: id === 936 ? "MOVIE" : "TV",
    }));
  },
}));
vi.mock("@/lib/safe-fetch", () => ({ safeFetch: async () => ({ ok: true, json: async () => ({ data: jikan }) }) }));
vi.mock("@/lib/arabic-text", async (real) => ({ ...(await real<object>()), googleTranslate: async () => "Monster" }));
vi.mock("@/lib/providers/jikan", () => ({ jikanReachable: async () => true }));
const { searchAnime } = await import("./search-anime");

beforeEach(() => {
  asked.length = 0;
  jikan = [];
});

it("a name typed as it is shown finds the anime, before what the translation finds", async () => {
  jikan = [
    { mal_id: 19, title: "Monster" },
    { mal_id: 5, title: "Monster Musume", type: "Movie", aired: { from: "2015-07-01" } },
  ];
  const hits = await searchAnime("مونستر");
  expect(hits[0]).toMatchObject({ meta: { id: "mal:19", type: "series", name: "Title 19" }, names: ["مونستر", "Title 19", "Taitoru 19"] });
  expect(hits.filter((h) => h.meta.id === "mal:19")).toHaveLength(1);
  expect(hits.find((h) => h.meta.id === "mal:5")!.meta).toMatchObject({ id: "mal:5", type: "movie", releaseInfo: "2015" });
});

it("the same titles are asked for once", async () => {
  await searchAnime("ناروتو");
  await searchAnime("ناروتو ");
  expect(asked).toHaveLength(1);
});

it("AniList is not asked about a name in English", async () => {
  await searchAnime("Naruto");
  expect(asked).toEqual([]);
});
