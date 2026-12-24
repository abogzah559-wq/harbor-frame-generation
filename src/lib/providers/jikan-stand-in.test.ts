import { beforeEach, describe, expect, it, vi } from "vitest";

const asked: string[] = [];
let jikanUp = true;
/** It takes the question and never answers. */
let jikanHangs = false;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const media = { id: 1, idMal: 7, title: { english: "Sky Harbor", romaji: "Sora no Minato" }, coverImage: {}, bannerImage: null, genres: ["Action"], description: "A story." };

beforeEach(() => {
  vi.resetModules();
  vi.useRealTimers();
  asked.length = 0;
  jikanHangs = false;
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (String(url).includes("jikan.moe")) {
      asked.push("jikan");
      if (jikanHangs) return new Promise((_, no) => init?.signal?.addEventListener("abort", () => no(new Error("aborted"))));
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
  it("are there after five seconds when Jikan does not answer at all, those without a stand-in too", async () => {
    vi.useFakeTimers();
    jikanHangs = true;
    const { GENRE, jikanByEra, jikanByGenre, jikanTopAiring, jikanTopTv, jikanUnderratedGems } = await import("./jikan");
    const lists = Promise.all([jikanTopTv(), jikanUnderratedGems(), jikanTopAiring(), jikanByEra("1990-01-01", "1999-12-31"), jikanByGenre(GENRE.Action)]);
    await vi.advanceTimersByTimeAsync(5500);
    expect((await lists).map((l) => l.length)).toEqual([0, 0, 1, 1, 1]);
    expect(asked.filter((a) => a === "jikan")).toHaveLength(1);
  });
  it("are waited for once when Jikan stops answering in the middle", async () => {
    vi.useFakeTimers();
    jikanUp = true;
    const { GENRE, jikanByGenre, jikanReachable } = await import("./jikan");
    expect(await jikanReachable()).toBe(true);
    jikanHangs = true;
    const first = jikanByGenre(GENRE.Action);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(await first).toHaveLength(1);
    const before = asked.filter((a) => a === "jikan").length;
    expect(await jikanByGenre(GENRE.Comedy)).toHaveLength(1);
    expect(asked.filter((a) => a === "jikan")).toHaveLength(before);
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
