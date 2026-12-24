import type { FranchiseEntry } from "@/lib/providers/anime-franchise";
import type { KitsuEpisode, KitsuStreamer } from "@/lib/providers/kitsu";
import type { TmdbDetail } from "@/lib/providers/tmdb";

export type AnimeDetailResult = {
  detail: TmdbDetail;
  /** the rest of the page comes as soon as each part is there */
  episodes: Promise<KitsuEpisode[]>;
  streamers: Promise<KitsuStreamer[]>;
  franchisePromise: Promise<FranchiseEntry[]>;
  enrichPromise: Promise<KitsuEpisode[]>;
  later: Array<Promise<Partial<TmdbDetail>>>;
  /** the entry it was found at: `kitsu:N`, or `anilist:N` while Kitsu does not have it */
  canonicalId: string;
};

export function emptyDetail(kind: "movie" | "tv"): TmdbDetail {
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
