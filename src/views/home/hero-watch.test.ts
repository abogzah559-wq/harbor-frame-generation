import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HeroMix } from "./hero-mix";

const net = vi.hoisted(() => ({ lists: async (): Promise<unknown[]> => [], asked: 0 }));
vi.mock("@/lib/providers/tmdb/tmdb-catalogs", () => {
  const list = () => (net.asked++, net.lists());
  return { tmdbTrending: list, tmdbDiscover: list };
});
vi.mock("@/lib/providers/tmdb/tmdb-client", () => ({
  IMG: "https://image.tmdb.org/t/p",
  effectiveTmdbLanguage: () => "ar",
  get: async () => ({ backdrops: [{ file_path: "/sharp.jpg", width: 3840, height: 2160 }] }),
}));

vi.mock("@/lib/arabic-meta", () => ({
  hasArabic: (text?: string) => /[\u0600-\u06ff]/.test(text ?? ""),
  arabicStory: async () => null,
}));

const titles = Array.from({ length: 8 }, (_, i) => ({
  id: `tmdb:movie:${i}`,
  type: "movie",
  name: `title ${i}`,
  background: "https://image.tmdb.org/t/p/w780/b.jpg",
  description: i === 7 ? "a story nobody can translate, so it stays out of the banner" : "قصة طويلة بما يكفي لتظهر في البانر كما هي دون ترجمة",
  releaseDate: new Date(Date.now() - 40 * 86_400_000).toISOString(),
}));
const after = (ms: number, value: unknown[]) => () => new Promise<unknown[]>((r) => setTimeout(() => r(value), ms));

describe("watchHeroMix", () => {
  let seen: HeroMix[] = [];
  let stop = () => {};
  const last = () => seen.at(-1);
  const found = () => (last()?.general.length ?? 0) > 0;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
    vi.resetModules();
    seen = [];
    net.asked = 0;
  });
  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const watch = async () => {
    const { watchHeroMix } = await import("./hero-watch");
    stop = watchHeroMix("key", true, (mix) => seen.push(mix));
  };

  it("builds a mix from lists that come later than they are waited for", async () => {
    net.lists = after(9000, titles);
    await watch();
    await vi.advanceTimersByTimeAsync(7000);
    expect(last()).toMatchObject({ general: [], anime: [], done: true });
    await vi.advanceTimersByTimeAsync(3000);
    expect(found() && last()!.done).toBe(true);
    expect(last()!.general[0].background).toContain("sharp.jpg");
    expect(seen.flatMap((m) => m.general).some((m) => m.id === "tmdb:movie:7")).toBe(false);
  });
  it("asks again by itself after a failure, and stops once there are titles", async () => {
    net.lists = async () => [];
    await watch();
    await vi.advanceTimersByTimeAsync(100);
    expect(last()?.done).toBe(true);
    expect(found()).toBe(false);
    net.lists = async () => titles;
    await vi.advanceTimersByTimeAsync(15_000);
    expect(found() && last()!.done).toBe(true);
    const { asked } = net;
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    window.dispatchEvent(new Event("online"));
    expect(net.asked).toBe(asked);
  });
  it("asks again at once when the network is back", async () => {
    net.lists = async () => [];
    await watch();
    await vi.advanceTimersByTimeAsync(2000);
    net.lists = async () => titles;
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(100);
    expect(found()).toBe(true);
  });
  it("asks again a moment later when the network is back right after an attempt", async () => {
    net.lists = async () => [];
    await watch();
    await vi.advanceTimersByTimeAsync(15_400);
    net.lists = async () => titles;
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(300);
    expect(found()).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(found()).toBe(true);
  });
  it("does not swap the banner when an older attempt answers after all", async () => {
    net.lists = after(20_000, titles.slice(0, 3));
    await watch();
    await vi.advanceTimersByTimeAsync(14_000);
    net.lists = async () => titles;
    await vi.advanceTimersByTimeAsync(2000);
    const mix = last();
    expect(mix!.general.length).toBeGreaterThan(3);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(last()).toBe(mix);
  });
  it("gives an empty mix without a key", async () => {
    const { watchHeroMix } = await import("./hero-watch");
    watchHeroMix("", true, (mix) => seen.push(mix));
    expect(seen).toEqual([{ general: [], anime: [], done: true }]);
  });
});
