import { aniZipByKitsu } from "@/lib/providers/anizip";
import { buildKitsuEpisodes, mergeAniZipEpisodes, tidyEpisodes } from "@/lib/providers/anime-episode-build";
import { animeKitsuMeta } from "@/lib/providers/anime-kitsu-addon";
import { kitsuAnime, kitsuEpisodes, type KitsuEpisode } from "@/lib/providers/kitsu";

/** Every entry numbers its episodes from 1: with this between them no two are alike. */
const MOST_EPISODES = 10_000;

const cache = new Map<number, Promise<KitsuEpisode[]>>();

function isPlayable(ep: KitsuEpisode): boolean {
  if (ep.streamId) return true;
  return !!(ep.imdbId?.startsWith("tt") && ep.imdbSeason != null && ep.imdbEpisode != null);
}

export function fetchEntryEpisodes(kitsuId: number): Promise<KitsuEpisode[]> {
  const cached = cache.get(kitsuId);
  if (cached) return cached;
  const p = (async () => {
    const [addonMeta, aniZip, anime] = await Promise.all([
      animeKitsuMeta(`kitsu:${kitsuId}`, true).catch(() => null),
      aniZipByKitsu(kitsuId, true).catch(() => null),
      kitsuAnime(kitsuId, true),
    ]);
    const raw = addonMeta?.videos?.length ? [] : await kitsuEpisodes(kitsuId, 100, true).catch(() => [] as KitsuEpisode[]);
    const eps = buildKitsuEpisodes(addonMeta, raw);
    mergeAniZipEpisodes(eps, aniZip);
    const sourceMetaId = `kitsu:${kitsuId}`;
    const out: KitsuEpisode[] = [];
    for (const ep of tidyEpisodes(eps, anime?.episodeCount)) {
      if (!isPlayable(ep)) continue;
      out.push({ ...ep, id: kitsuId * MOST_EPISODES + ep.number, sourceMetaId });
    }
    return out;
  })();
  cache.set(kitsuId, p);
  // Nothing may as well be no answer.
  void p.then((list) => list.length === 0 && cache.delete(kitsuId), () => cache.delete(kitsuId));
  return p;
}
