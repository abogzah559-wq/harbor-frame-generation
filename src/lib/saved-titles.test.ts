import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryItem } from "./stremio";

// The accounts as the services keep them, answered from here.
const net = vi.hoisted(() => ({
  library: new Map<string, object>(),
  planned: { movies: [] as object[], shows: [] as object[] },
  sent: [] as Array<{ path: string; body: Record<string, never> }>,
  down: (_path: string) => false as boolean,
}));
const answer = async (url: string, init?: { body?: string }) => {
  const path = new URL(url).pathname;
  const body = JSON.parse(init?.body ?? "{}");
  net.sent.push({ path, body });
  if (net.down(path)) throw new Error("network");
  const send = (data: unknown) => new Response(JSON.stringify(data));
  if (path.endsWith("/datastoreGet")) return send({ result: body.ids.flatMap((id: string) => net.library.get(id) ?? []) });
  if (path.endsWith("/datastorePut")) {
    for (const it of body.changes) net.library.set(it._id, it);
    return send({ result: { success: true } });
  }
  if (path.endsWith("/plantowatch")) return send(net.planned);
  return send({});
};
vi.mock("@/lib/safe-fetch", () => ({ safeFetch: answer }));
vi.stubGlobal("fetch", answer);

const data = new Map<string, string>();
vi.stubGlobal("window", globalThis);
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});
const signIn = (...services: Array<"stremio" | "trakt" | "simkl">) => {
  const on = (s: (typeof services)[number]) => services.includes(s);
  session.stremio = on("stremio") ? "key" : null;
  session.trakt = on("trakt");
  session.simkl = on("simkl");
};
const session = vi.hoisted(() => ({ stremio: null as string | null, trakt: false, simkl: false }));
vi.mock("@/lib/auth", () => ({ readActiveStremioAuthKey: () => session.stremio }));
vi.mock("@/lib/trakt/session", () => ({ getSession: () => (session.trakt ? { accessToken: "t" } : null), setSession: () => {} }));
vi.mock("@/lib/simkl/session", () => ({ getSession: () => (session.simkl ? { accessToken: "t" } : null), isAuthenticated: () => session.simkl, setSession: () => {} }));

const stremio = await import("./stremio");
const sync = await import("./stremio-watched-sync");
const list = await import("./watchlist");
const { removeFromCw } = await import("./cw-dismiss");
const { toggled } = await import("./media-list-store");
const { mergeWatchlist } = await import("@/views/library/watchlist-tab");

const DAY_ONE = "2026-01-01T00:00:00.000Z";
const item = (id: string, more: Partial<LibraryItem> = {}): LibraryItem => ({
  _id: id,
  type: "movie",
  name: id,
  removed: false,
  temp: false,
  _ctime: DAY_ONE,
  _mtime: DAY_ONE,
  ...more,
});
const played = { timeOffset: 60_000, duration: 600_000, flaggedWatched: 1, lastWatched: DAY_ONE };
const held = (id: string) => net.library.get(id) as LibraryItem;
const flags = (id: string) => [held(id).removed, held(id).temp];
const put = (...items: LibraryItem[]) => items.forEach((i) => net.library.set(i._id, i));
const sentTo = (part: string) => net.sent.filter((r) => r.path.includes(part));

beforeEach(async () => {
  net.library.clear();
  net.planned = { movies: [], shows: [] };
  net.down = () => false;
  data.clear();
  signIn();
  for (const service of ["stremio", "trakt", "simkl"] as const) list.setLinkedWatchlist(service, []);
  for (const e of list.readLocalEntries()) await list.removeFromWatchlist(e.id);
  net.sent.length = 0;
});

describe("marking as watched", () => {
  const film = { id: "tt1", type: "movie", name: "Film" } as const;
  const videos = [1, 2, 3].map((episode) => ({ id: `tt2:1:${episode}`, season: 1, episode, released: DAY_ONE })) as never;
  const series = { id: "tt2", type: "series", name: "Series" } as const;

  it("puts a new title in the history, not on the watchlist", async () => {
    expect(await sync.markMovieWatchedStremio("key", film, "tt1", true)).toBe(true);
    expect(await sync.setEpisodesWatchedStremio("key", series, "tt2", new Map([["1:1", true]]), videos)).toBe(true);
    expect([flags("tt1"), flags("tt2")]).toEqual([[true, true], [true, true]]);
  });

  it.each([[false, false], [true, true]])("leaves saved or not saved as it was (removed %s, temp %s)", async (removed, temp) => {
    put(item("tt1", { removed, temp }), item("tt2", { removed, temp, type: "series" }));
    await sync.markMovieWatchedStremio("key", film, "tt1", true);
    await sync.setEpisodesWatchedStremio("key", series, "tt2", new Map([["1:2", true]]), videos);
    expect([flags("tt1"), flags("tt2")]).toEqual([[removed, temp], [removed, temp]]);
    expect(held("tt1").state?.flaggedWatched).toBe(1);
  });

  it("writes nothing when the library could not be read", async () => {
    put(item("tt1"));
    net.down = (path) => path.endsWith("/datastoreGet");
    expect(await sync.markMovieWatchedStremio("key", film, "tt1", true)).toBe(false);
    expect(sentTo("/datastorePut")).toEqual([]);
  });

  it("adds the marks made here to the ones the title has by then", async () => {
    const { decodeWatchedEpisodes } = await import("./stremio-watched");
    const mark = (...marks: Array<[string, boolean]>) => sync.setEpisodesWatchedStremio("key", series, "tt2", new Map(marks), videos);
    await mark(["1:1", true], ["1:2", true]);
    await mark(["1:3", true], ["1:1", false]);
    expect([...(await decodeWatchedEpisodes(held("tt2").state?.watched, videos))].sort()).toEqual(["1:2", "1:3"]);
    const writes = sentTo("/datastorePut").length;
    await mark(["1:3", true]);
    expect(sentTo("/datastorePut").length).toBe(writes);
  });
});

describe("saving", () => {
  it("counts what the user saved, not what was only played", () => {
    expect([[false, false], [true, true], [true, false], [false, true]].map(([removed, temp]) => stremio.isBookmarked({ removed, temp }))).toEqual([true, false, false, false]);
  });

  it("does not write over a title it could not read", async () => {
    put(item("tt1", { state: played }));
    net.down = (path) => path.endsWith("/datastoreGet");
    await expect(stremio.saveStremioBookmark("key", "tt1", { name: "Film" })).rejects.toThrow();
    expect(held("tt1").state).toEqual(played);
  });

  it("sends a series with an imdb id to Trakt as a series", async () => {
    signIn("trakt");
    list.toggleWatchlist({ id: "tt5", type: "series", name: "Series" });
    await vi.waitFor(() => expect(sentTo("/sync/watchlist")).toHaveLength(1));
    expect(sentTo("/sync/watchlist")[0].body).toMatchObject({ shows: [{ ids: { imdb: "tt5" } }] });
  });
});

describe("taking off the watchlist", () => {
  it("keeps the history with the place where it stopped", async () => {
    signIn("stremio");
    put(item("tt1", { state: played }), item("tt2"));
    list.setLinkedWatchlist("stremio", [["tt1"], ["tt2"]]);
    expect(await list.removeFromWatchlist([{ id: "tt1", type: "movie" }, { id: "tt2", type: "movie" }])).toBe(true);
    expect([flags("tt1"), flags("tt2")]).toEqual([[true, true], [true, false]]);
    expect(held("tt1").state).toEqual(played);
  });

  it("goes for every id of the title, here and in the library", async () => {
    signIn("stremio");
    put(item("tt9"));
    list.toggleWatchlist({ id: "tmdb:tv:9", type: "series", name: "Series", imdbId: "tt9" });
    await vi.waitFor(() => expect(sentTo("/datastorePut")).toHaveLength(1));
    expect([list.watchlistHas("tt9"), list.watchlistHas("tmdb:tv:9")]).toEqual([true, true]);
    expect(await list.removeFromWatchlist({ id: "tt9", type: "series" })).toBe(true);
    expect([list.watchlistHas("tt9"), list.watchlistHas("tmdb:tv:9")]).toEqual([false, false]);
    expect(list.readLocalEntries()).toEqual([]);
    expect(held("tt9").removed).toBe(true);
  });

  it("leaves another season of the same anime alone", async () => {
    list.toggleWatchlist({ id: "kitsu:1", type: "series", name: "Season 1", imdbId: "tt3" });
    list.toggleWatchlist({ id: "kitsu:2", type: "series", name: "Season 2", imdbId: "tt3" });
    expect(list.readLocalEntries()).toHaveLength(2);
    await list.removeFromWatchlist({ id: "kitsu:2", type: "series", imdbId: "tt3" });
    expect(list.readLocalEntries().map((e) => e.id)).toEqual(["kitsu:1"]);
  });

  it("is not undone by a list asked for before", async () => {
    signIn("stremio");
    list.setLinkedWatchlist("stremio", [["tt31"], ["tt32"]]);
    const asked = Date.now() - 1000;
    await list.removeFromWatchlist({ id: "tt31", type: "movie" });
    list.setLinkedWatchlist("stremio", [["tt31"], ["tt32"]], asked);
    expect([list.watchlistHas("tt31"), list.watchlistHas("tt32")]).toEqual([false, true]);
    list.setLinkedWatchlist("stremio", [["tt31"], ["tt32"]], Date.now() + 1000);
    expect(list.watchlistHas("tt31")).toBe(true);
  });

  it("brings the mark back when the library did not take it, and works the next time", async () => {
    signIn("stremio");
    put(item("tt1"));
    list.setLinkedWatchlist("stremio", [["tt1"]]);
    net.down = (path) => path.endsWith("/datastorePut");
    const removal = list.removeFromWatchlist({ id: "tt1", type: "movie" });
    expect(list.watchlistHas("tt1")).toBe(false);
    expect(await removal).toBe(false);
    expect(list.watchlistHas("tt1")).toBe(true);
    net.down = () => false;
    expect(await list.removeFromWatchlist({ id: "tt1", type: "movie" })).toBe(true);
    expect([list.watchlistHas("tt1"), held("tt1").removed]).toEqual([false, true]);
  });

  it("takes many off in few requests, and says what is left when it stops half way", async () => {
    signIn("stremio");
    const ids = Array.from({ length: 150 }, (_, i) => `tt${100 + i}`);
    put(...ids.map((id) => item(id, { state: played })));
    list.setLinkedWatchlist("stremio", ids.map((id) => [id]));
    const all = ids.map((id) => ({ id, type: "movie" }));
    net.down = (path) => path.endsWith("/datastorePut") && sentTo("/datastorePut").length === 2;
    expect(await list.removeFromWatchlist(all)).toBe(false);
    expect(ids.filter((id) => list.watchlistHas(id))).toHaveLength(50);
    net.down = () => false;
    expect(await list.removeFromWatchlist(all.filter((t) => list.watchlistHas(t.id)))).toBe(true);
    expect(ids.every((id) => held(id).removed && held(id).temp && held(id).state?.timeOffset === 60_000)).toBe(true);
    expect(net.sent.length).toBe(5);
  });

  it("sends a series to Trakt as a series, all in one request", async () => {
    signIn("trakt");
    list.setLinkedWatchlist("trakt", [["tt5", "tmdb:tv:5"], ["tt6"]]);
    await list.removeFromWatchlist([{ id: "tt5", type: "series" }, { id: "tt6", type: "movie" }]);
    expect(net.sent.map((r) => [r.path, r.body])).toEqual([
      ["/sync/watchlist/remove", { movies: [{ ids: { imdb: "tt6" } }], shows: [{ ids: { imdb: "tt5" } }, { ids: { tmdb: 5 } }] }],
    ]);
  });

  it("leaves the other seasons of an anime on Simkl's list", async () => {
    signIn("simkl");
    const season = (mal: number) => ({ show: { ids: { simkl: 10 + mal, imdb: "tt3", mal } } });
    net.planned = { movies: [], shows: [season(1), season(2)] };
    list.setLinkedWatchlist("simkl", [["tt3", "mal:1"], ["tt3", "mal:2"]]);
    await list.removeFromWatchlist({ id: "mal:2", type: "series", imdbId: "tt3" });
    expect(sentTo("/sync/history/remove").map((r) => r.body)).toEqual([{ movies: [], shows: [{ ids: { simkl: 12, imdb: "tt3", mal: 2 } }] }]);
    expect(list.watchlistHas("mal:1")).toBe(true);
    // The number at MyAnimeList is not to be had: which season it is stays open.
    net.sent.length = 0;
    await list.removeFromWatchlist({ id: "kitsu:900001", type: "series", imdbId: "tt3" });
    expect(sentTo("/sync/history/remove")).toEqual([]);
    net.planned.shows = [season(1)];
    await list.removeFromWatchlist({ id: "kitsu:900001", type: "series", imdbId: "tt3" });
    expect(sentTo("/sync/history/remove")).toHaveLength(1);
  });

  it("says so when the library did not take a title nobody knew was saved", async () => {
    signIn("stremio");
    list.setLinkedWatchlist("stremio", []);
    put(item("tt1", { temp: true }));
    net.down = (path) => path.endsWith("/datastorePut");
    expect(await list.removeFromWatchlist({ id: "tt1", type: "movie" })).toBe(false);
    net.down = (path) => path.endsWith("/datastoreGet");
    expect(await list.removeFromWatchlist({ id: "tt2", type: "movie" })).toBe(true);
  });

  it("never deletes what was watched on Simkl", async () => {
    signIn("simkl");
    net.planned = {
      movies: [{ movie: { ids: { simkl: 1, imdb: "tt1" } } }, { last_watched_at: DAY_ONE, movie: { ids: { simkl: 2, imdb: "tt2" } } }],
      shows: [{ watched_episodes_count: 3, show: { ids: { simkl: 3, imdb: "tt3" } } }, { show: { ids: { simkl: 4, imdb: "tt4" } } }],
    };
    await list.removeFromWatchlist(["tt1", "tt2", "tt3", "tt8"].map((id) => ({ id })));
    expect(sentTo("/sync/history/remove").map((r) => r.body)).toEqual([{ movies: [{ ids: { simkl: 1, imdb: "tt1" } }], shows: [] }]);
    expect(sentTo("/sync/add-to-list").map((r) => r.body)).toEqual([
      { movies: [{ to: "completed", ids: { simkl: 2, imdb: "tt2" }, watched_at: DAY_ONE }], shows: [{ to: "watching", ids: { simkl: 3, imdb: "tt3" } }] },
    ]);
  });
});

it("removing from continue watching leaves saved or not saved as it is by then", async () => {
  const seen = item("tt1", { state: played });
  put({ ...seen, removed: true, temp: true });
  removeFromCw(seen, "key");
  await vi.waitFor(() => expect(held("tt1").state?.timeOffset).toBe(0));
  expect(flags("tt1")).toEqual([true, true]);
});

it("the star comes off under whichever id the title was added", () => {
  const added = toggled(new Map(), { id: "tmdb:movie:1", type: "movie", name: "Film" });
  expect([...toggled(added, { id: "tt1", altIds: [null, "tmdb:movie:1"] }).keys()]).toEqual([]);
  expect([...toggled(added, { id: "tt2", altIds: [undefined] }).keys()]).toEqual(["tmdb:movie:1", "tt2"]);
});

it("a card of the watchlist stands for all the ids of its title, but not for another film of that name", () => {
  const local = (id: string) => ({ id, type: "movie", name: "Dune", addedAt: 1 }) as const;
  const cards = mergeWatchlist([local("tmdb:movie:7"), local("tt2")], [item("tt1", { name: "Dune" })], []);
  expect(cards.map((c) => c.ids)).toEqual([["tt1", "tmdb:movie:7"], ["tt2"]]);
});
