import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Settings } from "@/lib/settings";
import type { HomeRow } from "./home-types";
import { homeCacheKey, readHomeCache, writeHomeCache } from "./home-rows";
import { isOwnRow, withLostRows, withoutDeletedAddons } from "./saved-rows";

const disk = vi.hoisted(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  return kept;
});
/** What the services answer; an address without an answer cannot be reached. */
const net = vi.hoisted(() => ({ answers: {} as Record<string, unknown>, titles: true }));
const answer = vi.hoisted(() => async (path: string) => {
  const hit = Object.keys(net.answers).find((k) => path.includes(k));
  if (!hit) throw new Error("unreachable");
  return net.answers[hit];
});
vi.mock("@/lib/trakt/client", () => ({ traktRequest: answer }));
vi.mock("@/lib/simkl/client", () => ({ simklRequest: answer }));
vi.mock("@/lib/safe-fetch", () => ({
  safeFetch: async (url: string) => new Response(JSON.stringify(await answer(url))),
}));
vi.mock("@/lib/trakt/hydrate", () => ({
  hydrateTraktItems: async (items: { ids: { imdb?: string } }[]) =>
    net.titles ? items.map((i) => ({ id: i.ids.imdb, type: "movie", name: "x", poster: "p" })) : [],
}));

const row = (key: string, name = key): HomeRow => ({ key, type: "movie", name, metas: [], page: 1, hasMore: false });
const films = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `${i}`, year: 2026, ids: { imdb: `tt${i}` } }));
const list = (n: number) => films(n).map((movie) => ({ type: "movie", listed_at: "", movie }));

describe("withLostRows", () => {
  const saved = ["a", "b", "c", "d"].map((k) => row(k, "saved"));
  const show = (rows: HomeRow[]) => rows.map((r) => (r.name === "saved" ? r.key.toUpperCase() : r.key)).join("");
  const lost = (...keys: string[]) => (r: HomeRow) => keys.includes(r.key);
  it("keeps the saved copy of a lost row in its place", () => {
    expect(show(withLostRows([row("a"), row("c")], saved, lost("b", "d")))).toBe("aBcD");
    expect(show(withLostRows([], saved, lost("a", "b", "c", "d")))).toBe("ABCD");
  });
  it("lets go of a row that is empty now", () => {
    expect(show(withLostRows([row("a")], saved, lost("d")))).toBe("aD");
    expect(show(withLostRows([], saved, lost()))).toBe("");
  });
  it("shows no name twice", () => {
    const old = [row("a", "أفلام"), row("b", "Popular Movies"), row("c", "Popular")];
    const now = [row("b", "Popular Movies")];
    expect(withLostRows(now, old, lost("a", "c"), { dedup: true }).map((r) => r.key)).toEqual(["a", "b"]);
    expect(withLostRows(now, old, lost("a", "c")).map((r) => r.key)).toEqual(["a", "b", "c"]);
  });
  it("shows no saved name twice", () => {
    const old = [row("a", "Popular"), row("b", "Popular")];
    expect(withLostRows([], old, lost("a", "b"), { dedup: true }).map((r) => r.key)).toEqual(["a"]);
  });
  it("tells Harbor's own rows from an addon's", () => {
    const of = (key: string, base?: string) => ({ ...row(key), metas: [{ id: "tt1", type: "movie", name: "x", addonOrigin: base && { id: "x", name: "x", base } }] }) as HomeRow;
    expect([of("tmdb-popular-movies"), of("tmdb-addon-movie-top", "https://a.test")].map(isOwnRow)).toEqual([true, false]);
  });
  it("follows a new order", () => {
    expect(show(withLostRows([row("c"), row("a")], saved, lost("b")))).toBe("caB");
  });
});

describe("rows of a deleted addon", () => {
  const of = (key: string, base?: string) => ({ ...row(key), metas: [{ id: "tt1", type: "movie", name: "x", addonOrigin: base && { id: "x", name: "x", base } }] }) as HomeRow;
  const installed = (...bases: string[]) => disk.set("harbor.installed-addons", JSON.stringify(bases.map((b) => ({ id: b, transportUrl: `${b}/manifest.json`, installedAt: 1 }))));
  const settings = { homeMode: "harbor", region: "SA" } as unknown as Settings;
  const signedOut = homeCacheKey(settings, null);
  const start = () => withoutDeletedAddons(readHomeCache(signedOut, []))?.rows.map((r) => r.key);

  it("do not come back when the account is closed", () => {
    installed("https://a.test", "https://b.test");
    writeHomeCache(signedOut, [of("own"), of("a", "https://a.test"), of("b", "https://b.test")], []);
    // An account is opened, "a" is deleted, and what is saved then is the account's.
    installed("https://b.test");
    writeHomeCache(homeCacheKey(settings, "key"), [of("own"), of("b", "https://b.test")], []);
    expect(start()).toEqual(["own", "b"]);
  });
  it("leave nothing behind when it was the last one", () => {
    installed("https://a.test");
    writeHomeCache(signedOut, [of("a", "https://a.test")], []);
    installed();
    expect(start()).toBeUndefined();
    writeHomeCache(signedOut, [], []);
    expect(disk.has(signedOut)).toBe(false);
  });
});

describe("rows of an account", () => {
  const settings = { homeMode: "harbor", region: "SA" } as unknown as Settings;
  const key = homeCacheKey(settings, "key");
  it("are not shown to the next one", () => {
    writeHomeCache(key, [{ ...row("a"), metas: [{ id: "tt1", type: "movie", name: "x" }] }], [], "first");
    expect(readHomeCache(key, [], "second")).toBeNull();
    expect(readHomeCache(key, [], "first")?.rows.map((r) => r.key)).toEqual(["a"]);
  });
  it("saved by a version that did not say whose they are still open the home", () => {
    writeHomeCache(key, [{ ...row("a"), metas: [{ id: "tt1", type: "movie", name: "x" }] }], []);
    expect(readHomeCache(key, [], "first")?.rows).toHaveLength(1);
  });
});

describe("rows that are missing", () => {
  beforeEach(() => {
    net.answers = {};
    net.titles = true;
  });
  const run = async (build: (onLost: (key: string) => void) => Promise<HomeRow[]>) => {
    const lost: string[] = [];
    const rows = await build((key) => lost.push(key));
    return { rows: rows.map((r) => r.key).sort(), lost: lost.sort() };
  };
  const trakt = async () => {
    const { buildTraktHomeRows } = await import("@/lib/trakt/home-rails");
    return run((onLost) => buildTraktHomeRows("", onLost));
  };
  const simkl = async () => {
    const { buildSimklHomeRows } = await import("@/lib/simkl/home-rails");
    const on = { watching: true, plantowatch: true };
    const settings = { simklHomeRailsEnabled: true, simklUpNextRailEnabled: true, simklTrendingRailEnabled: true, tmdbKey: "", simklGranularFilters: { shows: on, anime: on, movies: on } };
    return run((onLost) => buildSimklHomeRows(settings as unknown as Settings, onLost));
  };

  it("Trakt: an emptied list is not a lost one", async () => {
    net.answers = { "/sync/watchlist": [], "/recommendations/movies": films(5), "/recommendations/shows": [] };
    expect(await trakt()).toEqual({ rows: ["trakt-recs-movies"], lost: ["trakt-upcoming"] });
  });
  it("Trakt: a list whose titles cannot be looked up is lost", async () => {
    net.answers = { "/sync/watchlist": list(5), "/recommendations/movies": [], "/recommendations/shows": [], "/calendars": [] };
    net.titles = false;
    expect(await trakt()).toEqual({ rows: [], lost: ["trakt-watchlist"] });
  });
  it("Simkl: an emptied list is not a lost one", async () => {
    const trending = { movies: films(5) };
    net.answers = { "/plantowatch": null, "trending": trending };
    const { rows, lost } = await simkl();
    expect(rows).toEqual(["simkl-trending"]);
    expect(lost).toEqual(["simkl-upcoming", "simkl-watching-anime", "simkl-watching-shows"]);
  });
});
