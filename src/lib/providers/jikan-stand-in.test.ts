import { beforeEach, describe, expect, it, vi } from "vitest";

const asked: string[] = [];
let jikanUp = true;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const media = { id: 1, idMal: 7, title: { english: "Sky Harbor", romaji: "Sora no Minato" }, coverImage: {}, bannerImage: null, genres: ["Action"], description: "A story." };

beforeEach(() => {
  vi.resetModules();
  vi.useRealTimers();
  asked.length = 0;
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (String(url).includes("jikan.moe")) {
      asked.push("jikan");
      if (!jikanUp) throw new TypeError("Failed to fetch");
      return reply({ data: [] });
    }
    asked.push(JSON.stringify(JSON.parse(String(init?.body)).variables));
    return reply({ data: { Page: { media: [media] } } });
  });
});

describe("the anime lists when Jikan cannot be reached", () => {
  it("come from AniList, with story and genres, after one question to Jikan", async () => {
    jikanUp = false;
    const { GENRE, jikanByGenre, jikanTopAiring } = await import("./jikan");
    const [airing, romance] = await Promise.all([jikanTopAiring(), jikanByGenre(GENRE.SliceOfLife, 2)]);
    expect(airing[0]).toMatchObject({ id: "mal:7", name: "Sky Harbor", description: "A story.", genres: ["Action"] });
    expect(romance).toHaveLength(1);
    expect(asked.filter((a) => a === "jikan")).toHaveLength(1);
    expect(asked[1]).toContain('"sort":["TRENDING_DESC"],"status":"RELEASING"');
    expect(asked[2]).toContain('"page":2');
    expect(asked[2]).toContain('"genre":"Slice of Life"');
  });
  it("those named after MyAnimeList stay empty", async () => {
    jikanUp = false;
    const { jikanReachable, jikanUnderratedGems } = await import("./jikan");
    expect(await jikanReachable()).toBe(false);
    expect(await jikanUnderratedGems()).toEqual([]);
    expect(asked.every((a) => a === "jikan")).toBe(true);
  });
  it("Jikan is asked again after ten minutes, and not while it answers", async () => {
    vi.useFakeTimers();
    jikanUp = false;
    const { jikanReachable } = await import("./jikan");
    expect(await jikanReachable()).toBe(false);
    jikanUp = true;
    expect(await jikanReachable()).toBe(false);
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    expect(await jikanReachable()).toBe(true);
    vi.setSystemTime(Date.now() + 60 * 60 * 1000);
    expect(await jikanReachable()).toBe(true);
    expect(asked).toHaveLength(2);
  });
});
