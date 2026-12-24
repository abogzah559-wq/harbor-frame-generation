import { describe, expect, it } from "vitest";
import { firstSeason, toLinks } from "./anime-links";

const entry = (kitsu: number, media: string, season: number | null) => ({ kitsu, media, "thetvdb-season": season, "themoviedb-season": season });

describe("the first season of a show", () => {
  it("is not its first special", () => {
    expect(firstSeason([entry(7694, "OVA", 0), entry(8671, "TV", 2), entry(7442, "TV", 1), entry(46038, "SPECIAL", 4)])).toBe(7442);
  });

  it("is the series that runs through all seasons, not one of its films", () => {
    expect(firstSeason([entry(806, "MOVIE", 0), entry(800, "MOVIE", 0), entry(720, "TV", null), entry(4682, "OVA", 0)])).toBe(720);
  });

  it("is nothing for a film", () => {
    expect(firstSeason([entry(11614, "MOVIE", null)])).toBeNull();
  });
});

describe("the links of an anime", () => {
  it("say which season of the show it is", () => {
    const links = toLinks("anilist:20958", { kitsu: 8671, thetvdb: 267440, "thetvdb-season": 2 });
    expect(links).toMatchObject({ kitsu: 8671, tvdb: 267440, tvdbSeason: 2, isShow: false });
    expect(toLinks("anilist:18397", { "thetvdb-season": 0 }).tvdbSeason).toBe(0);
  });
});
