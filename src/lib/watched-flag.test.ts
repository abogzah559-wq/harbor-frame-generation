import { beforeEach, expect, it, vi } from "vitest";

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) });
});

it("knows a film by its number on TMDB that was watched by the one on IMDb", async () => {
  saved.set("harbor.tmdb.imdb.v1", JSON.stringify({ "tmdb:movie:1": "tt1", "tmdb:movie:2": "tt2", "tmdb:movie:3": null }));
  saved.set("harbor.moviewatched.v1", JSON.stringify(["tt1"]));
  const { isMetaWatched } = await import("./watched-flag");
  expect([1, 2, 3, 4].map((n) => isMetaWatched(`tmdb:movie:${n}`, "movie"))).toEqual([true, false, false, false]);
  expect(isMetaWatched("tmdb:movie:1", "series")).toBe(false);
});
