import { describe, expect, it } from "vitest";
import type { KitsuEpisode } from "@/lib/providers/kitsu";
import type { Episode } from "@/lib/providers/tmdb";
import type { TvdbOrder } from "@/lib/providers/tvdb-order";
import { buildAnimeOrder, orderedSeasons } from "./anime-order-utils";

const DAY = 24 * 60 * 60 * 1000;
const day = (n: number) => new Date(Date.UTC(2020, 0, 1) + n * DAY).toISOString().slice(0, 10);

/** Seasons of `sizes` episodes, one a week, with `gaps` days before each season. */
function orderOf(sizes: number[], gaps: number[] = []): TvdbOrder {
  let abs = 0;
  let at = 0;
  const absByEpId = new Map<number, number>();
  const bySeason = new Map<number, Episode[]>();
  sizes.forEach((size, i) => {
    at += gaps[i] ?? 0;
    const season = i + 1;
    bySeason.set(
      season,
      Array.from({ length: size }, (_, e): Episode => {
        absByEpId.set(++abs, abs);
        at += 7;
        return { id: abs, seasonNumber: season, episodeNumber: e + 1, name: `T${abs}`, overview: "", stillPath: null, airDate: day(at), runtime: null, voteAverage: null } as Episode;
      }),
    );
  });
  const seasons = [...bySeason].map(([n, eps]) => ({ id: n, seasonNumber: n, name: `S${n}`, overview: "", posterPath: null, episodeCount: eps.length, airDate: eps[0].airDate })) as TvdbOrder["seasons"];
  return { seasons, bySeason, absByEpId, imageByAbs: new Map() };
}
/** Episodes 1..n of an entry which starts at `season` of the show. */
const entry = (n: number, more: (i: number) => Partial<KitsuEpisode> = () => ({})) =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, number: i + 1, seasonNumber: 1, title: `K${i + 1}`, streamId: `kitsu:1:${i + 1}`, airdate: day(7 * (i + 1)), absoluteNumber: i + 1, ...more(i + 1) }) as KitsuEpisode);
const show = (order: TvdbOrder, episodes: KitsuEpisode[]) => {
  const built = buildAnimeOrder(order, episodes, "Specials", "tt1");
  return built && built.items.map((i) => [i.key, built.subsetByKey.get(i.key)!.map((e) => e.streamId ?? `${e.sourceMetaId}:${e.imdbSeason}:${e.imdbEpisode}`)] as const);
};

describe("the seasons of TheTVDB on the page of an anime", () => {
  it("are those the entry has, with its own episodes", () => {
    expect(show(orderOf([2, 3]), entry(5))).toEqual([["1", ["kitsu:1:1", "kitsu:1:2"]], ["2", ["kitsu:1:3", "kitsu:1:4", "kitsu:1:5"]]]);
  });

  it("are none when the entry is one season: the others have pages of their own", () => {
    expect(show(orderOf([3, 3, 3]), entry(3))).toBeNull();
    const second = entry(3, (i) => ({ absoluteNumber: 3 + i, imdbSeason: 2, imdbEpisode: i }));
    expect(show(orderOf([3, 3, 3]), second)).toBeNull();
  });

  it("have the newest episode before Kitsu does, played by its place in the show", () => {
    expect(show(orderOf([2, 3]), entry(4))![1]).toEqual(["2", ["kitsu:1:3", "kitsu:1:4", "tt1:2:3"]]);
  });

  it("keep what TheTVDB does not have", () => {
    expect(show(orderOf([2, 2]), entry(5))!.at(-1)).toEqual(["specials", ["kitsu:1:5"]]);
  });

  it("do not mix entries that number their episodes alike", () => {
    const pool = [...entry(2, () => ({ absoluteNumber: undefined, imdbSeason: 1 })), ...entry(2, (i) => ({ id: 10_000 + i, absoluteNumber: undefined, streamId: `kitsu:2:${i}`, imdbSeason: 2, imdbEpisode: i }))];
    const seasons = orderedSeasons(orderOf([2, 2]), pool, "tt1", (e) => e.absoluteNumber);
    expect(seasons[1].episodes.map((e) => e.streamId)).toEqual(["kitsu:2:1", "kitsu:2:2"]);
    expect(seasons[0].episodes.map((e) => e.sourceMetaId)).toEqual(["tt1", "tt1"]);
  });
});
