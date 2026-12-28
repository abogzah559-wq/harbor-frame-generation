import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickEvictions, type Entry } from "@/lib/disk-store";
import { firstOf } from "./first-of";
import { openInOrder } from "./in-order";
import { bannerSize, cardSized, earlyCopy, tileSized, tmdbSized, widthOfCopy } from "./tmdb-size";

const cache = (n: number, size: number) =>
  new Map<string, Entry>(Array.from({ length: n }, (_, i) => [`u${i}`, { size, at: n - i, saved: 0 }]));

describe("pickEvictions", () => {
  it("drops nothing within the limits", () => {
    expect(pickEvictions(cache(10, 10), 100, 10)).toEqual([]);
  });
  it("drops the least recently shown until under 90% of the bytes", () => {
    // 11 of 10 bytes, limit 100: 2 go (90 left), and u10 is the oldest
    expect(pickEvictions(cache(11, 10), 100, 99)).toEqual(["u10", "u9"]);
  });
  it("respects the number of pictures as well", () => {
    expect(pickEvictions(cache(11, 1), 1000, 10)).toEqual(["u10", "u9"]);
  });
});

describe("firstOf", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const answer = (value: string, ms: number) => () => new Promise<string>((r) => setTimeout(() => r(value), ms));
  const failing = (ms: number) => () => new Promise<string>((_, no) => setTimeout(() => no(new Error("x")), ms));

  it("does not start the second way while the first one answers in time", async () => {
    const second = vi.fn(answer("b", 1));
    const p = firstOf([answer("a", 100), second], 500, 5000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toBe("a");
    expect(second).not.toHaveBeenCalled();
  });
  it("goes on at once after a failure", async () => {
    const p = firstOf([failing(10), answer("b", 10)], 500, 5000);
    await vi.advanceTimersByTimeAsync(30);
    expect(await p).toBe("b");
  });
  it("asks the second way when the first is silent, and stops the loser", async () => {
    let stopped = false;
    const silent = (signal: AbortSignal) =>
      new Promise<string>((_, no) => signal.addEventListener("abort", () => ((stopped = true), no(new Error("stopped")))));
    const p = firstOf([silent, answer("b", 10)], 500, 5000);
    await vi.advanceTimersByTimeAsync(520);
    expect(await p).toBe("b");
    expect(stopped).toBe(true);
  });
  it("does not ask twice for an answer that is on its way, however slow", async () => {
    const second = vi.fn(answer("b", 1));
    const slow = (_: AbortSignal, alive: () => void) =>
      new Promise<string>((r) => {
        for (let ms = 400; ms < 9000; ms += 400) setTimeout(alive, ms);
        setTimeout(() => r("a"), 9000);
      });
    const p = firstOf([slow, second], 500, 5000);
    await vi.advanceTimersByTimeAsync(9100);
    expect(await p).toBe("a");
    expect(second).not.toHaveBeenCalled();
  });
  it("asks the second way when an answer stops half way", async () => {
    const stuck = (_: AbortSignal, alive: () => void) => new Promise<string>(() => void setTimeout(alive, 400));
    const p = firstOf([stuck, answer("b", 10)], 500, 5000);
    await vi.advanceTimersByTimeAsync(920);
    expect(await p).toBe("b");
  });
  it("still takes a slow first answer when the second way fails", async () => {
    const p = firstOf([answer("a", 900), failing(10)], 500, 5000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toBe("a");
  });
  it("rejects when all fail, and when nothing ever answers", async () => {
    const all = firstOf([failing(10), failing(10)], 500, 5000);
    const never = firstOf([() => new Promise<string>(() => {})], 500, 5000);
    const results = Promise.allSettled([all, never]);
    await vi.advanceTimersByTimeAsync(6000);
    expect((await results).map((r) => r.status)).toEqual(["rejected", "rejected"]);
  });
});

describe("openInOrder", () => {
  /** Tries addresses 0, 1, 2; only the ones in `works` open. */
  const run = async (works: number[], here: number, steady = false) => {
    const tried: number[] = [];
    const ok = await openInOrder(3, here, steady, async (i) => (tried.push(i), works.includes(i)));
    return [ok, tried.join("")];
  };
  it("takes the first that works", async () => {
    expect(await run([1, 2], -1)).toEqual([true, "01"]);
    expect(await run([0, 1], 0)).toEqual([true, "0"]);
  });
  it("draws the one that is here, then a better one", async () => {
    expect(await run([0, 1, 2], 1)).toEqual([true, "10"]);
    expect(await run([1, 2], 1)).toEqual([true, "10"]);
    expect(await run([0, 1, 2], 1, true)).toEqual([true, "1"]);
  });
  it("goes on to the others, once each, when the one that is here is damaged", async () => {
    expect(await run([2], 1)).toEqual([true, "102"]);
    expect(await run([2], 1, true)).toEqual([true, "102"]);
    expect(await run([], 1)).toEqual([false, "102"]);
  });
});

describe("banner size", () => {
  it("follows the window and never exceeds what it can show", () => {
    expect([1024, 1280, 1281, 1920, 1921, 3840].map((w) => bannerSize(w, true))).toEqual([
      "w1280", "w1280", "w1920", "w1920", "original", "original",
    ]);
    expect(bannerSize(3840, false)).toBe("w1280");
  });
  it("only touches TMDB addresses", () => {
    expect(tmdbSized("https://image.tmdb.org/t/p/w780/a.jpg", "w1920")).toBe("https://image.tmdb.org/t/p/w1920/a.jpg");
    expect(tmdbSized("https://images.metahub.space/background/medium/tt1/img", "w1920")).toBe("https://images.metahub.space/background/medium/tt1/img");
  });
});

describe("the copy for a tile", () => {
  const HUB = "https://images.metahub.space/background/big/tt1/img";
  it("is TMDB's own, or a narrower one under a name of its own", () => {
    expect(tileSized("https://image.tmdb.org/t/p/original/a.jpg")).toBe("https://image.tmdb.org/t/p/w780/a.jpg");
    expect(widthOfCopy(tileSized(HUB))).toBe(960);
    expect(widthOfCopy(HUB)).toBeUndefined();
  });
  it("is the picture itself where there is nothing to fetch", () => {
    for (const url of ["/nuvio/art/a.webp", "data:image/png;base64,AA", "blob:x"]) expect(tileSized(url)).toBe(url);
  });
});

it("knows the copies that hosts have of a cover", () => {
  const anilist = (size: string) => `https://s4.anilist.co/file/anilistcdn/media/anime/cover/${size}/bx1-a.png`;
  const kitsu = (size: string) => `https://media.kitsu.app/anime/poster_images/7442/${size}.jpg`;
  const metahub = (size: string) => `https://images.metahub.space/poster/${size}/tt1/img`;
  expect([186, 228, 230, 600].map((w) => cardSized(anilist("large"), w))).toEqual(["medium", "medium", "large", "large"].map(anilist));
  // 284 pixels wide, but only as tall as a card of 268.
  expect([230, 284, 350, 500].map((w) => cardSized(kitsu("large"), w))).toEqual(["small", "medium", "medium", "large"].map(kitsu));
  expect([230, 350].map((w) => cardSized(metahub("medium"), w))).toEqual(["small", "medium"].map(metahub));
  // Never larger than what was given, and nothing else is touched.
  expect(cardSized(anilist("medium"), 400)).toBe(anilist("medium"));
  for (const other of [metahub("big"), "https://a.example/cover/large/1.jpg", "https://image.tmdb.org/t/p/original/a.jpg"]) expect(cardSized(other, 100)).toBe(other);
  expect([anilist("large"), kitsu("medium"), metahub("medium"), "https://image.tmdb.org/t/p/w500/a.jpg", "https://image.tmdb.org/t/p/w1280/a.jpg"].map(earlyCopy)).toEqual(
    [anilist("small"), kitsu("tiny"), metahub("small"), "https://image.tmdb.org/t/p/w92/a.jpg", "https://image.tmdb.org/t/p/w300/a.jpg"],
  );
  const tvdb = (end: string) => `https://artworks.thetvdb.com/banners/v4/series/1/backgrounds/6a${end}.jpg`;
  expect(["https://images.metahub.space/background/big/tt1/img", "https://assets.fanart.tv/fanart/a-1.jpg", tvdb(""), tvdb("_t")].map(earlyCopy)).toEqual(
    ["https://images.metahub.space/background/small/tt1/img", "https://assets.fanart.tv/preview/a-1.jpg", tvdb("_t"), undefined],
  );
  expect([anilist("small"), metahub("small"), "https://a.example/1.jpg"].map(earlyCopy)).toEqual([undefined, undefined, undefined]);
});
