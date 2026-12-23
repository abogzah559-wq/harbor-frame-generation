import { beforeEach, describe, expect, it, vi } from "vitest";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});
const { removeFromWatchlist, setWatchlistAggregate, subscribeWatchlist, watchlistHas } = await import("./watchlist");

describe("the list the linked services hold", () => {
  beforeEach(() => data.clear());

  it("tells its listeners once per change, even when one of them sends the same list again", () => {
    let told = 0;
    const stop = subscribeWatchlist(() => {
      if (++told < 50) setWatchlistAggregate(["tt1", "tt2"]);
    });
    setWatchlistAggregate(["tt2", "tt1"]);
    expect(told).toBe(1);
    expect(watchlistHas("tt1")).toBe(true);
    setWatchlistAggregate(["tt2"]);
    expect(watchlistHas("tt1")).toBe(true); // the listener put it back
    expect(told).toBe(3);
    stop();
  });

  it("lets go of a title removed in the library", () => {
    setWatchlistAggregate(["tt1", "tt2"]);
    removeFromWatchlist("tt1");
    expect([watchlistHas("tt1"), watchlistHas("tt2")]).toEqual([false, true]);
  });
});
