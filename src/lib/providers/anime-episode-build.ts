import { pickEpisodeTitle, type AniZipMapping } from "@/lib/providers/anizip";
import type { AnimeKitsuMeta } from "@/lib/providers/anime-kitsu-addon";
import type { KitsuEpisode } from "@/lib/providers/kitsu";
import { t } from "@/lib/i18n";

/** "Episode 5", "Ep. 5", "第5話", "TBA": what a service writes while it knows no name. */
const isNumberOnly = (title: string) => /^(?:(?:episode|ep\.?|#)\s*\d+|第?\s*\d+\s*話|tb[ad])$/i.test(title.trim());
const nameOr = (title: string | undefined, otherwise: string) => (title && !isNumberOnly(title) ? title : otherwise);

export function buildKitsuEpisodes(
  addonMeta: AnimeKitsuMeta | null,
  kitsuRawEpisodes: KitsuEpisode[],
): KitsuEpisode[] {
  if (!addonMeta?.videos || addonMeta.videos.length === 0) return kitsuRawEpisodes;
  const kitsuById = new Map<number, KitsuEpisode>();
  for (const ep of kitsuRawEpisodes) kitsuById.set(ep.number, ep);
  return addonMeta.videos.map((v): KitsuEpisode => {
    const k = kitsuById.get(v.episode);
    return {
      id: k?.id ?? v.episode,
      number: v.episode,
      seasonNumber: v.season ?? 1,
      title: nameOr(v.title, nameOr(k?.title, t("Episode {n}", { n: v.episode }))),
      synopsis: v.overview ?? k?.synopsis ?? "",
      thumbnail: v.thumbnail ?? k?.thumbnail ?? null,
      airdate: v.released ?? k?.airdate ?? null,
      length: k?.length ?? null,
      streamId: v.id,
      imdbId: v.imdb_id,
      imdbSeason: v.imdbSeason,
      imdbEpisode: v.imdbEpisode,
    };
  });
}

export function mergeAniZipEpisodes(episodes: KitsuEpisode[], aniZip: AniZipMapping | null): void {
  if (!aniZip?.episodes) return;
  const azImdb = aniZip.mappings?.imdb_id;
  for (const ep of episodes) {
    const az = aniZip.episodes[String(ep.number)];
    if (!az) continue;
    const enrichedTitle = pickEpisodeTitle(az);
    if (enrichedTitle && !isNumberOnly(enrichedTitle) && (!ep.title || ep.title === t("Episode {n}", { n: ep.number }))) {
      ep.title = enrichedTitle;
    }
    if (az.overview && !ep.synopsis) ep.synopsis = az.overview;
    if (az.image && !ep.thumbnail) ep.thumbnail = az.image;
    if (az.airDate) ep.airdate = az.airDate;
    if (az.runtime && !ep.length) ep.length = az.runtime;
    if (az.filler) ep.filler = true;
    if (az.absoluteEpisodeNumber) ep.absoluteNumber = az.absoluteEpisodeNumber;
    if (ep.rating == null && az.rating != null) {
      const r = Number(az.rating);
      if (Number.isFinite(r) && r > 0) ep.rating = r;
    }
    if (az.seasonNumber != null && az.seasonNumber > 0 && az.episodeNumber != null) {
      if (azImdb) ep.imdbId = azImdb;
      if (ep.imdbSeason == null) ep.imdbSeason = az.seasonNumber;
      if (ep.imdbEpisode == null) ep.imdbEpisode = az.episodeNumber;
    }
  }
}

const isUnknown = (ep: KitsuEpisode) =>
  !ep.thumbnail && !ep.synopsis && ep.title === t("Episode {n}", { n: ep.number });

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MOST_UNDESCRIBED = 26;

/**
 * Each episode once, in order. `planned` is how many there will be, where that is
 * known. Of a series without an end some lists run hundreds of episodes ahead:
 * of those nothing is known of, as many stay as can have been aired since the last
 * known one, and the next.
 */
export function tidyEpisodes(episodes: KitsuEpisode[], planned: number | undefined, now = Date.now()): KitsuEpisode[] {
  const byNumber = new Map<number, KitsuEpisode>();
  for (const ep of episodes) if (!byNumber.get(ep.number)?.streamId) byNumber.set(ep.number, ep);
  const out = [...byNumber.values()].sort((a, b) => a.number - b.number);
  if (planned) return out;
  let known = out.length;
  while (known > 0 && isUnknown(out[known - 1])) known--;
  if (known === 0) return out;
  const aired = Date.parse(out[known - 1].airdate ?? "");
  const since = Number.isFinite(aired) ? Math.max(0, Math.floor((now - aired) / WEEK_MS)) : 0;
  return out.slice(0, known + Math.min(since, MOST_UNDESCRIBED) + 1);
}
