import { describe, expect, it } from "vitest";
import { namedEpisode, ownStory } from "./shown-episode";

const series = { id: "tt1", type: "series", name: "A", description: "The story  of the series." } as const;
const ep = { season: 1, episode: 2, overview: "What happens in this one." };

describe("what is told about what is played", () => {
  it("an episode has its own story", () => {
    expect(ownStory(series, ep)).toBe("What happens in this one.");
  });
  it("the story of the series is never the story of an episode", () => {
    expect(ownStory(series, { ...ep, overview: " The story of the series.\n" })).toBe("");
    expect(ownStory(series, { season: 1, episode: 2 })).toBe("");
    expect(ownStory({ ...series, description: undefined }, ep)).toBe("What happens in this one.");
  });
  it("a film has no episode, although an anime film is played as one", () => {
    expect(namedEpisode({ ...series, type: "movie" }, ep)).toBeUndefined();
    expect(namedEpisode(series, ep)).toBe(ep);
  });
});
