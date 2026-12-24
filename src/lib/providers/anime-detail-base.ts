import type { FranchiseEntry } from "@/lib/providers/anime-franchise";
import type { KitsuEpisode, KitsuStreamer } from "@/lib/providers/kitsu";
import type { TmdbDetail } from "@/lib/providers/tmdb";

export type AnimeDetailResult = {
  detail: TmdbDetail;
  episodes: KitsuEpisode[];
  streamers: KitsuStreamer[];
  imdbId?: string;
  franchisePromise: Promise<FranchiseEntry[]>;
  enrichPromise: Promise<KitsuEpisode[]>;
  /** what the page does not wait for, each as soon as it is there */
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
