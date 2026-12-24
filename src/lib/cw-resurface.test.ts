import { beforeEach, describe, expect, it, vi } from "vitest";
import { isCwDismissed, removeFromCw } from "./cw-dismiss";
import { clearResurfaceCache, resurfaceCandidates, upNextCard } from "./cw-resurface";
import { fetchAdjacentEpisodes } from "./series-episodes";
import type { LibraryItem } from "./stremio";

vi.mock("./series-episodes", () => ({ fetchAdjacentEpisodes: vi.fn() }));

const finished = (id: string): LibraryItem => ({
  _id: id,
  name: id,
  type: "series",
  removed: false,
  temp: false,
  _ctime: "",
  _mtime: "",
  state: { timeOffset: 0, duration: 100, season: 1, episode: 12, flaggedWatched: 1, lastWatched: new Date().toISOString() },
});
const NEXT = { season: 1, episode: 1, airDate: "2020-01-01", meta: { id: "kitsu:2", type: "series" as const, name: "Show 2", poster: "/2.jpg" } };
const look = (library: LibraryItem[]) => resurfaceCandidates(library, new Set(), { tmdbKey: "", animeMode: "all" });

beforeEach(() => {
  clearResurfaceCache();
  vi.mocked(fetchAdjacentEpisodes).mockResolvedValue({ prev: null, next: NEXT });
});

describe("a finished season of an anime", () => {
  it("goes on with the next one, under its own name and id", async () => {
    const first = finished("kitsu:1");
    const card = upNextCard(first, (await look([first])).get("kitsu:1")!);
    expect(card).toMatchObject({ _id: "kitsu:2", name: "Show 2", poster: "/2.jpg", upNext: true, state: { season: 1, episode: 1, video_id: "kitsu:2:1:1" } });
  });

  it("does not when that one was begun", async () => {
    const list = await look([finished("kitsu:1"), { ...finished("kitsu:2"), state: { timeOffset: 40, duration: 100 } }]);
    expect(list.size).toBe(0);
  });

  it("is what goes away when the card is removed", () => {
    const card = upNextCard(finished("kitsu:3"), NEXT);
    removeFromCw(card, null);
    expect(isCwDismissed(finished("kitsu:3"))).toBe(true);
    expect(isCwDismissed(card)).toBe(true);
    expect(isCwDismissed(finished("kitsu:2"))).toBe(false);
  });
});
