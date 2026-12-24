import { beforeEach, expect, it, vi } from "vitest";

let answer: unknown;
const asked: string[] = [];
vi.mock("@/lib/safe-fetch", () => ({
  safeFetch: async (url: string) => {
    asked.push(new URL(url).searchParams.get("text")!);
    if (answer === undefined) throw new Error("offline");
    return { ok: true, json: async () => answer };
  },
}));
const { animeByName, animeNameById, animeNameBySound, personInArabic, tmdbName } = await import("./index");

beforeEach(() => {
  asked.length = 0;
  answer = undefined;
});

it("an anime has the same name by every id of it", () => {
  for (const id of ["anilist:19", "mal:19", "kitsu:10", "tt0434706", "tmdb:tv:30981", "kitsu:10:3"]) expect(animeNameById(id)).toBe("مونستر");
  expect(animeNameById("tt2560140")).toBe("أتاك أون تايتن");
  expect(animeNameById("mal:25777")).toBe("أتاك أون تايتن · الموسم 2");
});

it("is found by that name, however it is typed, the title itself before its films", () => {
  expect(animeByName("مونستر", 3)[0]).toBe(19);
  expect(animeByName("ناروتو", 3)[0]).toBe(20);
  expect(animeByName("اتاك اون تايتن", 1)).toEqual([16498]);
  expect(animeByName("ديمون سلاير", 8).map((id) => animeNameById(`anilist:${id}`)!.split(" · ")[0])).toEqual(Array(8).fill("ديمون سلاير"));
  expect(animeByName("مسلسل عن الطبخ", 8)).toEqual([]);
});

it("a title that is not in the table keeps its name", () => {
  expect(animeNameById("tt0340855")).toBeUndefined(); // the film "Monster" of 2003
  expect(tmdbName("tv", 30981, "وحش")).toBe("مونستر");
  expect(tmdbName("movie", 30981, "فيلم")).toBe("فيلم");
});

it.each([
  ["Kimetsu no Yaiba 2nd Season", "كيميتسو نو يايبا · الموسم 2"],
  ["Tensei Shitara Slime Datta Ken Season 2 Part 2", "تينسي شيتارا سلايم داتا كين · الموسم 2 · الجزء 2"],
  ["Shingeki no Kyojin: The Final Season", "شينغيكي نو كيوجين · الموسم الأخير"],
])("%s is written without asking anybody", async (title, name) => {
  expect(await animeNameBySound(title)).toBe(name);
  expect(asked).toEqual([]);
});

it("a foreign word it does not know is asked for by its sound", async () => {
  answer = ["SUCCESS", [["mardock scramble", ["مردوك سكرامبل"]]]];
  expect(await animeNameBySound("Mardock Scramble")).toBe("مردوك سكرامبل");
  expect(asked).toEqual(["mardock scramble"]);
});

it("writes the characters of an anime as they are said, or leaves them", () => {
  expect(["Kenzou Tenma", "Levi", "Usopp", "Rem", "Kite", "Nobutoshi Kanna", "Dr. Nakabachi", "Hesap Lütfen"].map(personInArabic)).toEqual([
    "كينزو تينما", "ليفاي", "أوسوب", "ريم", "كايت", "نوبوتوشي كانا", "دكتور ناكاباتشي", "Hesap Lütfen",
  ]);
});

it("tells being offline from a name that cannot be written", async () => {
  expect(await animeNameBySound("Mardock Scramble")).toBeNull();
  answer = ["SUCCESS", [["mardock scramble", ["مردوك"]]]];
  expect(await animeNameBySound("Mardock Scramble")).toBeUndefined();
});
