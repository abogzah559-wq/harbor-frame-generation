// "Next" from the first episode to the last one of a season: every press another file.
import { describe, expect, it } from "vitest";
import { ANIME_ABSOLUTE, ANIME_SECOND, OFFICE_4, OFFICE_5, S4_DOUBLES, S4_ONCE, S5_AS_LISTED, S5_DISC, titled, type Pack } from "./__fixtures__/episode-packs";
import { pickPackFile, type EpisodeHint } from "./episode-file";
import { inReleaseNumbers, plainHint, releaseEpisode, shownEpisodes, type Listed } from "./episode-hint";
import type { EpisodeTitle } from "./episode-titles";

const listed: Listed[] = [
  ...titled(OFFICE_4).map((e) => ({ ...e, season: 4 })),
  ...titled(OFFICE_5).map((e) => ({ ...e, season: 5 })),
];
/** Season 4 as the title page shows it with a TMDB key: the long ones counted once. */
const SHOWN_4 = titled([
  "Fun Run", "Dunder Mifflin Infinity", "Launch Party", "Money", "Local Ad", "Branch Wars", "Survivor Man",
  "The Deposition", "Dinner Party", "The Chair Model", "Night Out", "Did I Stutter?", "Job Fair", "Goodbye, Toby",
]);
/** And season 5 with a long one counted twice, where the other list has it once. */
const SHOWN_5 = titled(["Weight Loss (1)", "Weight Loss (2)", ...OFFICE_5.slice(1, 12), "Stress Relief (1)", "Stress Relief (2)", ...OFFICE_5.slice(13)]);

/** The halves in two files, numbered as the page does. */
const S5_HALVES: Pack = {
  pack: "The.Office.US.S05.720p.WEB",
  files: SHOWN_5.map((e) => `The.Office.S05E${String(e.episode).padStart(2, "0")}.${e.title.replace(/ \((\d)\)/, ".Part.$1").replace(/ /g, ".")}.720p.WEB.mkv`),
};

const files = ({ files }: Pack) => files.map((name, i) => ({ name, size: 1e9 + i }));

/** Presses "next" until the season is over. Returns the files in the order they played. */
function watch(pack: Pack, season: number, episodes: number[], hintOf: (episode: number) => EpisodeHint) {
  const list = files(pack);
  const played: Array<{ file: string; covers: number[] }> = [];
  for (let at: number | undefined = episodes[0]; at != null; ) {
    const hint = hintOf(at);
    const pick = pickPackFile(list, hint, { inOrder: true, pack: pack.pack });
    const covers: number[] = pick ? shownEpisodes(pick.episodes, hint, at) : [at];
    played.push({ file: pick ? list[pick.index].name : `none for ${at}`, covers });
    const last = Math.max(...covers);
    at = episodes.find((e) => e > last);
  }
  expect(season).toBeGreaterThan(0);
  return played;
}

const as = (shown: EpisodeTitle[], season: number) => (episode: number) => ({ ...inReleaseNumbers(shown, listed, season, episode) }) as EpisodeHint;
const numbers = (n: number, from = 1) => Array.from({ length: n }, (_, i) => from + i);
const distinct = (played: Array<{ file: string }>) => new Set(played.map((p) => p.file)).size;

describe("next, to the end of the season", () => {
  it.each([
    ["season 4, 19 on the list, doubles in the pack", S4_DOUBLES, 4, titled(OFFICE_4), 14],
    ["season 4, 14 on the page, doubles in the pack", S4_DOUBLES, 4, SHOWN_4, 14],
    ["season 4, 14 on the page and in the pack", S4_ONCE, 4, SHOWN_4, 14],
    ["season 4, 19 on the list, 14 in the pack", S4_ONCE, 4, titled(OFFICE_4), 14],
    ["season 5, counted alike", S5_AS_LISTED, 5, titled(OFFICE_5), 26],
    ["season 5, counted as the discs", S5_DISC, 5, titled(OFFICE_5), 26],
    ["season 5, 28 on the page, 26 in the pack", S5_AS_LISTED, 5, SHOWN_5, 26],
    ["season 5, 28 on the page and as the discs", S5_DISC, 5, SHOWN_5, 26],
    ["season 5, 28 on the page and in the pack", S5_HALVES, 5, SHOWN_5, 28],
  ] as const)("%s", (_name, pack, season, shown, count) => {
    const played = watch(pack, season, shown.map((e) => e.episode), as([...shown], season));
    expect(played.filter((p) => p.file.startsWith("none"))).toEqual([]);
    expect(played).toHaveLength(count);
    expect(distinct(played)).toBe(count);
    // In the order of the pack, with nothing left out.
    expect(played.map((p) => pack.files.indexOf(p.file))).toEqual(numbers(count, 0));
    expect(played.flatMap((p) => p.covers)).toEqual(shown.map((e) => e.episode));
  });

  it("an anime that counts on over its seasons", () => {
    expect(distinct(watch(ANIME_ABSOLUTE, 1, numbers(12), (episode) => ({ season: 1, episode, absolute: episode })))).toBe(12);
    const second = watch(ANIME_SECOND, 2, numbers(23), (episode) => ({ season: 2, episode, entryEpisode: episode, absolute: 24 + episode }));
    expect(distinct(second)).toBe(23);
    expect(second[0].file).toContain(" - 25");
  });
});

describe("the number that addons know an episode by", () => {
  it("is found by its name, first half and all", () => {
    const at = (episode: number) => as(SHOWN_4, 4)(episode).episode;
    expect(SHOWN_4.map((e) => at(e.episode))).toEqual([1, 3, 5, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(as(SHOWN_5, 5)(1).episode).toBe(1);
    expect(as(SHOWN_5, 5)(3)).toMatchObject({ season: 5, episode: 2 });
    expect(as(SHOWN_5, 5)(28)).toMatchObject({ season: 5, episode: 26 });
  });

  it("stays as it is when the lists agree, or the name says nothing", () => {
    expect(as(titled(OFFICE_5), 5)(14)).toMatchObject({ season: 5, episode: 14, absolute: 33 });
    expect(as(titled(numbers(20).map((n) => `Episode ${n}`)), 5)(14)).toMatchObject({ season: 5, episode: 14 });
    expect(inReleaseNumbers(titled(["Pilot"]), [], 1, 1)).toMatchObject({ season: 1, episode: 1 });
  });

  it("is for the search only: the episode keeps the number of the page", () => {
    const episode = { season: 4, episode: 5, name: "Local Ad" };
    expect(releaseEpisode(episode, { ...plainHint(episode)!, ...as(SHOWN_4, 4)(5) })).toEqual({ ...episode, imdbSeason: 4, imdbEpisode: 9 });
    expect(releaseEpisode(episode, plainHint(episode))).toBe(episode);
  });

  it("covers both halves in the numbers of the page", () => {
    const hint = as(SHOWN_4, 4)(1);
    expect(shownEpisodes([1, 2], hint, 1)).toEqual([1]);
    expect(shownEpisodes([1, 2], as(titled(OFFICE_4), 4)(2), 2)).toEqual([1, 2]);
    // One episode there, two on the page.
    expect(shownEpisodes([1], as(SHOWN_5, 5)(1), 1)).toEqual([1, 2]);
    expect(shownEpisodes([1], as(SHOWN_5, 5)(2), 2)).toEqual([1, 2]);
    expect(shownEpisodes(undefined, undefined, 7)).toEqual([7]);
    // A number that jumps is of another list.
    expect(shownEpisodes([3, 9], undefined, 3)).toEqual([3]);
  });
});
