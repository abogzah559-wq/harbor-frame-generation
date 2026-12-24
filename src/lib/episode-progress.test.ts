import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEpisodeProgress } from "./episode-progress";
import { setManualWatched } from "./manual-watched";
import { saveResumeMs } from "./resume";

const NONE = new Set<string>();
/** Episode `number` of an anime entry, which is `season`×`episode` of the show. */
const at = (show: string, id: string, number: number, season: number, episode: number, alsoAs?: string) =>
  getEpisodeProgress(id, 1, number, 24, show, NONE, undefined, undefined, undefined, undefined, season, episode, alsoAs);

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
});

describe("what was watched of an anime", () => {
  it("is not taken for the same number of another season", () => {
    setManualWatched("tt1", 1, 1, true);
    expect(at("tt1", "kitsu:7442", 1, 1, 1).watched).toBe(true);
    expect(at("tt1", "kitsu:8671", 1, 2, 1).watched).toBe(false);
  });

  it("is found by its place in the show", () => {
    setManualWatched("tt2", 2, 1, true);
    saveResumeMs("tt2", 12 * 60_000, 2, 1);
    expect(at("tt2", "kitsu:8671", 1, 2, 1)).toMatchObject({ watched: true, ratio: 1 });
    expect(at("tt2", "kitsu:7442", 1, 1, 1).watched).toBe(false);
  });

  it("is still found by the plain number where the entry never starts again", () => {
    setManualWatched("tt3", 1, 500, true);
    expect(at("tt3", "kitsu:12", 500, 14, 23).watched).toBe(true);
  });

  it("is found on the page of the show when it was watched on that of the entry", () => {
    saveResumeMs("kitsu:7442", 6 * 60_000, 1, 1);
    expect(at("tt4", "tt4", 1, 1, 1).ratio).toBe(0);
    expect(at("tt4", "tt4", 1, 1, 1, "kitsu:7442").ratio).toBe(0.25);
  });
});
