import { splitSeason } from "@/lib/anime-season";
import type { Meta } from "@/lib/cinemeta";
import { aniZipByKitsu } from "@/lib/providers/anizip";
import { buildKitsuEpisodes, mergeAniZipEpisodes, tidyEpisodes } from "@/lib/providers/anime-episode-build";
import { animeKitsuMeta } from "@/lib/providers/anime-kitsu-addon";
import { kitsuToTvdb, kitsuToImdb, externalToKitsu } from "@/lib/providers/anime-mapping";
import { buildFranchise, type FranchiseEntry } from "@/lib/providers/anime-franchise";
import { enrichEpisodes } from "@/lib/providers/anime-episode-enrich";
import { fanartMovie, fanartTv } from "@/lib/providers/fanart";
import {
  kitsuAnime,
  kitsuCharacters,
  kitsuEpisodes,
  kitsuRelated,
  kitsuSimilarByGenres,
  kitsuStreamingLinks,
  kitsuStudios,
  parseKitsuId,
  type KitsuEpisode,
  type KitsuStreamer,
} from "@/lib/providers/kitsu";
import { tmdbAnimeLogo, tmdbDetails } from "@/lib/providers/tmdb";
import type { CastEntry, TmdbDetail } from "@/lib/providers/tmdb";
import type { Settings } from "@/lib/settings";

export type AnimeDetailExtras = Partial<TmdbDetail>;

export type AnimeDetailResult = {
  detail: TmdbDetail;
  episodes: KitsuEpisode[];
  streamers: KitsuStreamer[];
  imdbId?: string;
  franchisePromise: Promise<FranchiseEntry[]>;
  enrichPromise: Promise<KitsuEpisode[]>;
  extrasPromise: Promise<AnimeDetailExtras>;
  kitsuId: number;
};

function emptyDetail(kind: "movie" | "tv"): TmdbDetail {
  return {
    kind,
    id: 0,
    imdbId: null,
    title: "",
    originalTitle: "",
    tagline: "",
    overview: "",
    voteCount: 0,
    status: "",
    genres: [],
    originalLanguage: "",
    spokenLanguages: [],
    productionCountries: [],
    productionCompanies: [],
    networks: [],
    productionCompaniesRich: [],
    productionCountriesRich: [],
    spokenLanguagesRich: [],
    networksRich: [],
    trailerYtId: null,
    trailerCandidates: [],
    extraVideos: [],
    gallery: { backdrops: [], posters: [], logos: [] },
    cast: [],
    crew: [],
    directors: [],
    writers: [],
    creators: [],
    producers: [],
    composer: [],
    cinematography: [],
    editor: [],
    recommendations: [],
    similar: [],
    seasons: [],
    numberOfSeasons: 0,
    numberOfEpisodes: 0,
    keywords: [],
  };
}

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

const FRANCHISE_CAST_CACHE = new Map<string, CastEntry[]>();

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
  if (kitsuId == null) return null;

  const [anime, addonMeta] = await Promise.all([
    kitsuAnime(kitsuId),
    animeKitsuMeta(`kitsu:${kitsuId}`).catch(() => null),
  ]);
  if (!anime) return null;

  const franchisePromise = buildFranchise(kitsuId, anime).catch(() => [] as FranchiseEntry[]);

  const slugify = (s: string) =>
    s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const effectiveSlugs =
    anime.genreSlugs.length > 0 ? anime.genreSlugs : anime.genres.map(slugify).filter(Boolean);

  const [kitsuRawEpisodes, characters, related, studios, streamers, genreSimilar, aniZip] = await Promise.all([
    kitsuEpisodes(kitsuId, 100),
    kitsuCharacters(kitsuId, 30),
    kitsuRelated(kitsuId),
    kitsuStudios(kitsuId),
    kitsuStreamingLinks(kitsuId),
    effectiveSlugs.length > 0
      ? kitsuSimilarByGenres(effectiveSlugs, kitsuId, 54)
      : Promise.resolve([] as Meta[]),
    aniZipByKitsu(kitsuId).catch(() => null),
  ]);

  const built = buildKitsuEpisodes(addonMeta, kitsuRawEpisodes);
  mergeAniZipEpisodes(built, aniZip);
  const episodes = tidyEpisodes(built, anime.episodeCount);

  let seriesImdb = aniZip?.mappings?.imdb_id ?? episodes.find((e) => e.imdbId)?.imdbId ?? null;
  if (!seriesImdb) seriesImdb = await kitsuToImdb(kitsuId).catch(() => null);

  if (seriesImdb?.startsWith("tt")) {
    for (const ep of episodes) {
      const [season, number] = ep.imdbSeason && ep.imdbEpisode ? [ep.imdbSeason, ep.imdbEpisode] : [1, ep.absoluteNumber ?? ep.number];
      ep.thumbnailFallback = `https://episodes.metahub.space/${ep.imdbId ?? seriesImdb}/${season}/${number}/w780.jpg`;
    }
  }

  const kind: "movie" | "tv" = anime.subtype === "movie" ? "movie" : "tv";

  const toCast = (chars: typeof characters): CastEntry[] =>
    chars.map((c, i) => ({
      id: c.id,
      name: c.name,
      character: c.voiceActor ?? (c.role === "main" ? "Main" : "Supporting"),
      profilePath: c.image ?? null,
      order: i,
    }));
  const cast: CastEntry[] = toCast(characters);
  const castKeys = [meta.id, `kitsu:${kitsuId}`];
  if (cast.length > 0) for (const k of castKeys) FRANCHISE_CAST_CACHE.set(k, cast);

  const franchiseIds = new Set<string>([meta.id, `kitsu:${kitsuId}`]);
  for (const r of related) franchiseIds.add(r.meta.id);

  const similarPool: Meta[] = [];
  // Every season is an entry of its own: one of each series is enough.
  const showOf = (name: string) => splitSeason(name).base.toLowerCase();
  const poolSeen = new Set([showOf(anime.title)]);
  for (const m of genreSimilar) {
    const show = showOf(m.name);
    if (franchiseIds.has(m.id) || poolSeen.has(show)) continue;
    poolSeen.add(show);
    similarPool.push(m);
  }
  const moreLikeThis = similarPool.slice(0, 14);
  const youMightLike = similarPool.slice(14, 28);

  const sortedStudios = [...studios].sort((a, b) => {
    const ra = STUDIO_ROLE_RANK[a.role] ?? 9;
    const rb = STUDIO_ROLE_RANK[b.role] ?? 9;
    return ra - rb;
  });
  const productionCompanies = Array.from(new Set(sortedStudios.map((s) => s.name)));
  const networks = Array.from(new Set(streamers.map((s) => s.service)));

  const detail: TmdbDetail = {
    ...emptyDetail(kind),
    id: anime.id,
    imdbId: addonMeta?.imdb_id ?? null,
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
    productionCompanies,
    networks,
    trailerYtId: anime.trailerYtId ?? null,
    trailerCandidates: anime.trailerYtId ? [anime.trailerYtId] : [],
    gallery: { backdrops: anime.backdrop ? [anime.backdrop] : [], posters: [], logos: [] },
    cast,
    recommendations: moreLikeThis,
    similar: youMightLike,
    numberOfEpisodes: anime.episodeCount ?? 0,
    numberOfSeasons: kind === "tv" ? 1 : 0,
    firstAirDate: anime.startDate,
    lastAirDate: anime.endDate,
  };

  const enrichPromise = enrichEpisodes(episodes, settings, kitsuId, seriesImdb)
    .then(() => episodes)
    .catch(() => episodes);

  const extrasPromise: Promise<AnimeDetailExtras> = (async () => {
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
    const patch: AnimeDetailExtras = {
      logo,
      backdrop,
      poster,
      imdbId: addonMeta?.imdb_id ?? tmdbFull?.imdbId ?? null,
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
    if (cast.length === 0) {
      let fallback: CastEntry[] | undefined;
      for (const k of castKeys) {
        const c = FRANCHISE_CAST_CACHE.get(k);
        if (c?.length) {
          fallback = c;
          break;
        }
      }
      if (!fallback && tmdbFull?.cast?.length) {
        fallback = tmdbFull.cast;
        for (const k of castKeys) FRANCHISE_CAST_CACHE.set(k, tmdbFull.cast);
      }
      if (fallback) patch.cast = fallback;
    }
    return patch;
  })().catch(() => ({}) as AnimeDetailExtras);

  const franchiseResult = (async () => {
    const [franchise, extras] = await Promise.all([franchisePromise, extrasPromise]);
    if (extras.logo) for (const f of franchise) if (!f.meta.logo) f.meta.logo = extras.logo;
    return franchise;
  })();

  return {
    detail,
    episodes,
    streamers,
    imdbId: addonMeta?.imdb_id,
    franchisePromise: franchiseResult,
    enrichPromise,
    extrasPromise,
    kitsuId,
  };
}
