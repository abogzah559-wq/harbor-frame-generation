import { describe, expect, it } from "vitest";
import type { AnimeKitsuMeta, AnimeKitsuVideo } from "./anime-kitsu-addon";
import { buildKitsuEpisodes, mergeAniZipEpisodes, tidyEpisodes } from "./anime-episode-build";

const DAY = 24 * 60 * 60 * 1000;
const video = (episode: number, more: Partial<AnimeKitsuVideo> = {}): AnimeKitsuVideo => ({
  id: `kitsu:12:${episode}`,
  title: `Episode ${episode}`,
  season: 1,
  episode,
  ...more,
});
const known = (episode: number, released: string) =>
  video(episode, { title: `Name ${episode}`, overview: "Story", thumbnail: `/${episode}.jpg`, released });
const build = (videos: AnimeKitsuVideo[]) => buildKitsuEpisodes({ id: "kitsu:12", type: "series", name: "", videos } as AnimeKitsuMeta, []);

describe("the episodes of an anime", () => {
  it("have the word of the interface where a service only wrote a number", () => {
    const names = build([video(1), video(2, { title: "Ep. 2" }), video(3, { title: "第3話" }), video(4, { title: "Episode of Bardock" })]).map((e) => e.title);
    expect(names).toEqual(["الحلقة 1", "الحلقة 2", "الحلقة 3", "Episode of Bardock"]);
  });

  it("get a name from the second service", () => {
    const eps = build([video(1), video(2)]);
    mergeAniZipEpisodes(eps, { episodes: { "1": { episodeNumber: 1, titles: { en: "I'm Luffy!" } }, "2": { episodeNumber: 2, titles: { en: "Episode 2" } } } });
    expect(eps.map((e) => e.title)).toEqual(["I'm Luffy!", "الحلقة 2"]);
  });

  it("are there once and in order", () => {
    const eps = tidyEpisodes(build([video(3), video(1), video(2), { ...video(1), title: "Again" }]), 3);
    expect(eps.map((e) => [e.number, e.title])).toEqual([[1, "الحلقة 1"], [2, "الحلقة 2"], [3, "الحلقة 3"]]);
  });

  it("do not run hundreds ahead in a series without an end", () => {
    const list = build([known(1, "2026-09-13T14:15:00.000Z"), known(2, "2026-09-20T14:15:00.000Z"), ...Array.from({ length: 240 }, (_, i) => video(i + 3))]);
    const last = Date.parse("2026-09-20T14:15:00.000Z");
    expect(tidyEpisodes(list, undefined, last + DAY).at(-1)?.number).toBe(3);
    // Two more were aired that nobody has described yet.
    expect(tidyEpisodes(list, undefined, last + 15 * DAY).at(-1)?.number).toBe(5);
  });

  it("are all shown when it is known how many there will be, or nothing is known", () => {
    const twelve = build(Array.from({ length: 12 }, (_, i) => (i < 3 ? known(i + 1, "2026-01-01") : video(i + 1))));
    expect(tidyEpisodes(twelve, 12)).toHaveLength(12);
    expect(tidyEpisodes(build([video(1), video(2)]), undefined)).toHaveLength(2);
  });
});
