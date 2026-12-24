import { personInArabic } from "@/lib/anime-names";
import { splitSeason } from "@/lib/anime-season";
import type { Meta } from "@/lib/cinemeta";
import { t } from "@/lib/i18n";
import { aniZipByKitsu } from "@/lib/providers/anizip";
import { buildKitsuEpisodes, mergeAniZipEpisodes, tidyEpisodes } from "@/lib/providers/anime-episode-build";
import { animeKitsuMeta } from "@/lib/providers/anime-kitsu-addon";
import { kitsuToTvdb, kitsuToImdb, externalToKitsu } from "@/lib/providers/anime-mapping";
import { anilistCast, anilistDetails } from "@/lib/providers/anime-detail-anilist";
import { emptyDetail, type AnimeDetailResult } from "@/lib/providers/anime-detail-base";
import { buildFranchise, type FranchiseEntry } from "@/lib/providers/anime-franchise";
import { enrichEpisodes } from "@/lib/providers/anime-episode-enrich";
import { fanartMovie, fanartTv } from "@/lib/providers/fanart";
import {
  kitsuAnime,
  kitsuCharacters,
  kitsuEpisodes,
  kitsuRelated,
  kitsuSimilar,
  kitsuStreamingLinks,
  kitsuStudios,
  parseKitsuId,
} from "@/lib/providers/kitsu";
import { tmdbAnimeLogo, tmdbDetails } from "@/lib/providers/tmdb";
import type { CastEntry, TmdbDetail } from "@/lib/providers/tmdb";
import type { Settings } from "@/lib/settings";

const STATUS_LABELS: Record<string, string> = {
  current: "Currently Airing",
  finished: "Finished Airing",
  tba: "TBA",
  unreleased: "Unreleased",
  upcoming: "Upcoming",
};

const STUDIO_ROLE_RANK: Record<string, number> = {
  studio: 0,
  production: 1,
  licensor: 2,
};

const kitsuCast = async (kitsuId: number): Promise<CastEntry[]> =>
  (await kitsuCharacters(kitsuId, 30)).map((c, order) => ({
    id: -c.id,
    isCharacter: true as const,
    name: personInArabic(c.name),
    character: t(c.role === "main" ? "Main character" : "Supporting character"),
    profilePath: c.image,
    order,
  }));

export async function animeDetails(
  settings: Settings,
  meta: Meta,
): Promise<AnimeDetailResult | null> {
  let kitsuId = parseKitsuId(meta.id);
  if (kitsuId == null) {
    const ext: Array<[string, string]> = [
      ["mal:", "myanimelist"],
      ["anilist:", "anilist"],
      ["anidb:", "anidb"],
    ];
    for (const [prefix, source] of ext) {
      if (meta.id.startsWith(prefix)) {
        const n = parseInt(meta.id.slice(prefix.length), 10);
        if (Number.isFinite(n)) kitsuId = await externalToKitsu(source, n);
        break;
      }
    }
  }
  if (kitsuId == null) return anilistDetails(meta);

  // All of it is asked for at once; the page has its name and story with the first.
  const animePromise = kitsuAnime(kitsuId);
  const addonPromise = animeKitsuMeta(`kitsu:${kitsuId}`).catch(() => null);
  const rawEpisodes = kitsuEpisodes(kitsuId, 100);
  const aniZipPromise = aniZipByKitsu(kitsuId).catch(() => null);
  const castPromise = anilistCast(kitsuId).catch(() => [] as CastEntry[]);
  const relatedPromise = kitsuRelated(kitsuId);
  const studiosPromise = kitsuStudios(kitsuId);
  const streamers = kitsuStreamingLinks(kitsuId);

  const anime = await animePromise;
  if (!anime) return null;

  const franchisePromise = buildFranchise(kitsuId, anime).catch(() => [] as FranchiseEntry[]);

  const listed = (async () => {
    const [addonMeta, raw, aniZip] = await Promise.all([addonPromise, rawEpisodes, aniZipPromise]);
    const built = buildKitsuEpisodes(addonMeta, raw);
    mergeAniZipEpisodes(built, aniZip);
    const episodes = tidyEpisodes(built, anime.episodeCount);
    const imdb = aniZip?.mappings?.imdb_id ?? episodes.find((e) => e.imdbId)?.imdbId ?? null;
    // Only a list from elsewhere has to be fetched for it, and once a week.
    const seriesImdb = imdb ?? (await kitsuToImdb(kitsuId).catch(() => null));
    if (seriesImdb?.startsWith("tt")) {
      for (const ep of episodes) {
        const [season, number] = ep.imdbSeason && ep.imdbEpisode ? [ep.imdbSeason, ep.imdbEpisode] : [1, ep.absoluteNumber ?? ep.number];
        ep.thumbnailFallback = `https://episodes.metahub.space/${ep.imdbId ?? seriesImdb}/${season}/${number}/w780.jpg`;
      }
    }
    return { episodes, seriesImdb };
  })();
  const episodes = listed.then((l) => l.episodes);

  const kind: "movie" | "tv" = anime.subtype === "movie" ? "movie" : "tv";

  const makers = async (): Promise<Partial<TmdbDetail>> => {
    const [studios, services] = await Promise.all([studiosPromise, streamers]);
    const rank = (role: string) => STUDIO_ROLE_RANK[role] ?? 9;
    return {
      productionCompanies: [...new Set([...studios].sort((a, b) => rank(a.role) - rank(b.role)).map((s) => s.name))],
      networks: [...new Set(services.map((s) => s.service))],
    };
  };

  const detail: TmdbDetail = {
    ...emptyDetail(kind),
    id: anime.id,
    title: anime.title,
    originalTitle: anime.title,
    overview: anime.synopsis,
    poster: anime.poster,
    backdrop: anime.backdrop,
    year: anime.year,
    rating: meta.imdbRating ?? anime.rating,
    voteCount: anime.popularityRank ?? 0,
    runtime: anime.episodeLength ? `${anime.episodeLength}m` : undefined,
    status: anime.status ? STATUS_LABELS[anime.status] ?? anime.status : "",
    genres: anime.genres,
    originalLanguage: "ja",
    spokenLanguages: ["Japanese"],
    productionCountries: ["Japan"],
    trailerYtId: anime.trailerYtId ?? null,
    trailerCandidates: anime.trailerYtId ? [anime.trailerYtId] : [],
    gallery: { backdrops: anime.backdrop ? [anime.backdrop] : [], posters: [], logos: [] },
    numberOfEpisodes: anime.episodeCount ?? 0,
    numberOfSeasons: kind === "tv" ? 1 : 0,
    firstAirDate: anime.startDate,
    lastAirDate: anime.endDate,
  };

  const enrichPromise = listed.then(async ({ episodes, seriesImdb }) => {
    await enrichEpisodes(episodes, settings, kitsuId, seriesImdb).catch(() => {});
    return episodes;
  });

  const alike = async (): Promise<Partial<TmdbDetail>> => {
    const franchiseIds = new Set<string>([meta.id, `kitsu:${kitsuId}`]);
    for (const r of await relatedPromise) franchiseIds.add(r.meta.id);

    const similarPool: Meta[] = [];
    // Every season is an entry of its own: one of each series is enough.
    const showOf = (name: string) => splitSeason(name).base.toLowerCase();
    const poolSeen = new Set([showOf(anime.title)]);
    for (const m of await kitsuSimilar(anime, kitsuId, 54)) {
      const show = showOf(m.name);
      if (franchiseIds.has(m.id) || poolSeen.has(show)) continue;
      poolSeen.add(show);
      similarPool.push(m);
    }
    return { recommendations: similarPool.slice(0, 14), similar: similarPool.slice(14, 28) };
  };

  /** What TMDB and fanart.tv add, and whom TMDB lists as the cast. */
  const extras = async (): Promise<{ patch: Partial<TmdbDetail>; actors: CastEntry[] }> => {
    const [tmdbHit, tvdbId] = await Promise.all([
      settings.tmdbKey
        ? tmdbAnimeLogo(settings.tmdbKey, anime.title, anime.year, kind).catch(() => null)
        : Promise.resolve(null),
      settings.fanartKey && kind === "tv" ? kitsuToTvdb(kitsuId).catch(() => null) : Promise.resolve(null),
    ]);
    let logo: string | undefined;
    let backdrop = anime.backdrop;
    let poster = anime.poster;
    let backdrops: string[] = anime.backdrop ? [anime.backdrop] : [];
    if (tmdbHit) {
      if (tmdbHit.logo) logo = tmdbHit.logo;
      if (tmdbHit.backdrop) {
        backdrop = tmdbHit.backdrop;
        backdrops = [tmdbHit.backdrop];
      }
    }
    const fanartPromise =
      settings.fanartKey && kind === "movie" && tmdbHit?.tmdbId
        ? fanartMovie(settings.fanartKey, tmdbHit.tmdbId).catch(() => null)
        : settings.fanartKey && kind === "tv" && tvdbId
          ? fanartTv(settings.fanartKey, tvdbId).catch(() => null)
          : Promise.resolve(null);
    const tmdbFullPromise =
      settings.tmdbKey && tmdbHit?.tmdbId
        ? tmdbDetails(settings.tmdbKey, {
            id: `tmdb:${kind === "movie" ? "movie" : "tv"}:${tmdbHit.tmdbId}`,
            type: kind === "movie" ? "movie" : "series",
            name: anime.title,
          } as Meta).catch(() => null)
        : Promise.resolve(null);
    const [fa, fullRaw] = await Promise.all([fanartPromise, tmdbFullPromise]);
    if (fa) {
      if (fa.logo) logo = fa.logo;
      if (fa.backdrops.length > 0) {
        backdrop = fa.backdrops[0];
        backdrops = fa.backdrops;
      }
      if (fa.poster) poster = fa.poster;
    }
    let tmdbFull: TmdbDetail | null = null;
    if (fullRaw) {
      const ay = Number(anime.year);
      const ty = Number(fullRaw.year);
      if (!Number.isFinite(ay) || !Number.isFinite(ty) || Math.abs(ty - ay) <= 1) tmdbFull = fullRaw;
    }
    const patch = {
      logo,
      backdrop,
      poster,
      ...(tmdbFull?.imdbId && !(await addonPromise)?.imdb_id ? { imdbId: tmdbFull.imdbId } : {}),
      extraVideos: tmdbFull?.extraVideos ?? [],
      gallery: {
        backdrops: Array.from(new Set([...backdrops, ...(tmdbFull?.gallery.backdrops ?? [])])),
        posters: tmdbFull?.gallery.posters ?? [],
        logos: tmdbFull?.gallery.logos ?? [],
      },
      crew: tmdbFull?.crew ?? [],
      directors: tmdbFull?.directors ?? [],
      writers: tmdbFull?.writers ?? [],
      creators: tmdbFull?.creators ?? [],
      producers: tmdbFull?.producers ?? [],
      composer: tmdbFull?.composer ?? [],
      cinematography: tmdbFull?.cinematography ?? [],
      editor: tmdbFull?.editor ?? [],
      keywords: tmdbFull?.keywords ?? [],
    };
    return { patch, actors: tmdbFull?.cast ?? [] };
  };

  const more = extras().catch(() => ({ patch: {}, actors: [] as CastEntry[] }));
  const cast = async (): Promise<Partial<TmdbDetail>> => {
    const voiced = await castPromise;
    if (voiced.length > 0) return { cast: voiced };
    const { actors } = await more;
    return { cast: actors.length > 0 ? actors : await kitsuCast(kitsuId) };
  };

  return {
    detail,
    episodes,
    streamers,
    franchisePromise,
    enrichPromise,
    later: [
      more.then((m) => m.patch),
      addonPromise.then((addon) => (addon?.imdb_id ? { imdbId: addon.imdb_id } : {})),
      cast(),
      makers(),
      alike(),
    ],
    canonicalId: `kitsu:${kitsuId}`,
  };
}
