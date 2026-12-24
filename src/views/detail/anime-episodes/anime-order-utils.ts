import type { Episode } from "@/lib/providers/tmdb";
import type { KitsuEpisode } from "@/lib/providers/kitsu";
import { seasonDateRange, type TvdbOrder } from "@/lib/providers/tvdb-order";
import type { PickerItem } from "../series-episodes/season-arc-picker";
import { t } from "@/lib/i18n";

export type AnimeOrderBuild = { items: PickerItem[]; subsetByKey: Map<string, KitsuEpisode[]> };

/** Weekly, with a break of a few weeks: later than that another entry goes on. */
const SAME_RUN_MS = 30 * 24 * 60 * 60 * 1000;

const absolute = (ep: KitsuEpisode) => ep.absoluteNumber ?? ep.number;

/** An episode only TheTVDB has. It belongs to the show, not to an entry of Kitsu,
 *  whose numbers are others: it is played and remembered by the show's id. */
function fromTvdb(e: Episode, abs: number | undefined, image: string | undefined, imdbId: string | null): KitsuEpisode {
  return {
    id: -e.id,
    number: e.episodeNumber,
    seasonNumber: e.seasonNumber,
    title: e.name || t("Episode {n}", { n: e.episodeNumber }),
    synopsis: e.overview ?? "",
    thumbnail: image ?? null,
    airdate: e.airDate ?? null,
    length: e.runtime ?? null,
    imdbSeason: e.seasonNumber,
    imdbEpisode: e.episodeNumber,
    absoluteNumber: abs,
    sourceMetaId: imdbId?.startsWith("tt") ? imdbId : undefined,
  };
}

/** The seasons of TheTVDB, each with the episodes of `pool` it is made of. */
export function orderedSeasons(
  ordering: TvdbOrder,
  pool: KitsuEpisode[],
  imdbId: string | null,
  absoluteOf: (ep: KitsuEpisode) => number | undefined = absolute,
): Array<{ item: PickerItem; episodes: KitsuEpisode[] }> {
  const byPair = new Map<string, KitsuEpisode>();
  const byAbs = new Map<number, KitsuEpisode>();
  for (const ep of pool) {
    const abs = absoluteOf(ep);
    if (abs != null && !byAbs.has(abs)) byAbs.set(abs, ep);
    if (ep.imdbSeason == null || ep.imdbSeason < 1 || ep.imdbEpisode == null) continue;
    const key = `${ep.imdbSeason}:${ep.imdbEpisode}`;
    if (!byPair.has(key)) byPair.set(key, ep);
  }
  return ordering.seasons.flatMap((s) => {
    const bucket = ordering.bySeason.get(s.seasonNumber) ?? [];
    if (s.seasonNumber < 1 || bucket.length === 0) return [];
    const episodes = bucket.map((e) => {
      const abs = ordering.absByEpId.get(e.id);
      const image = abs != null ? ordering.imageByAbs.get(abs) : undefined;
      const match = byPair.get(`${e.seasonNumber}:${e.episodeNumber}`) ?? (abs != null ? byAbs.get(abs) : undefined);
      if (!match) return fromTvdb(e, abs, image, imdbId);
      return !match.thumbnail && image ? { ...match, thumbnail: image } : match;
    });
    const item = { key: String(s.seasonNumber), name: s.name, count: episodes.length, year: s.airDate?.slice(0, 4), ...seasonDateRange(bucket) };
    return [{ item, episodes }];
  });
}

/** Without the episodes of the other entries of the show: those have a page of their
 *  own. The newest ones, which Kitsu does not have yet, stay. */
function ofThisEntry(episodes: KitsuEpisode[]): KitsuEpisode[] {
  const own = (ep: KitsuEpisode) => ep.id >= 0;
  const first = episodes.findIndex(own);
  if (first < 0) return [];
  const last = episodes.length - 1 - [...episodes].reverse().findIndex(own);
  const out = episodes.slice(first, last + 1);
  for (const ep of episodes.slice(last + 1)) {
    const gap = Date.parse(ep.airdate ?? "") - Date.parse(out.at(-1)!.airdate ?? "");
    if (!(gap <= SAME_RUN_MS)) break;
    out.push(ep);
  }
  return out;
}

export function buildAnimeOrder(
  ordering: TvdbOrder | null,
  episodes: KitsuEpisode[],
  specialsLabel: string,
  imdbId: string | null = null,
): AnimeOrderBuild | null {
  if (!ordering) return null;
  const items: PickerItem[] = [];
  const subsetByKey = new Map<string, KitsuEpisode[]>();
  const matched = new Set<number>();
  for (const season of orderedSeasons(ordering, episodes, imdbId)) {
    const own = ofThisEntry(season.episodes);
    if (own.length === 0) continue;
    for (const ep of own) matched.add(ep.id);
    items.push({ ...season.item, count: own.length });
    subsetByKey.set(season.item.key, own);
  }
  if (items.length < 2) return null;

  const leftovers = episodes.filter((ep) => !matched.has(ep.id));
  if (leftovers.length > 0) {
    items.push({ key: "specials", name: specialsLabel, count: leftovers.length, extra: true });
    subsetByKey.set("specials", leftovers);
  }
  return { items, subsetByKey };
}
