import { titleMeta, topMovies, topSeries, type Meta } from "@/lib/cinemeta";
import { kept } from "@/lib/kept-answers";
import type { CastEntry, TmdbDetail } from "./tmdb/tmdb-details";
import type { PersonRef } from "./tmdb/tmdb-people";

type CinemetaMeta = {
  id?: string;
  imdb_id?: string;
  moviedb_id?: number;
  name?: string;
  type?: string;
  cast?: string[];
  director?: string[];
  writer?: string[];
  country?: string;
  description?: string;
  releaseInfo?: string | number;
  year?: number;
  released?: string;
  runtime?: string;
  imdbRating?: string;
  logo?: string;
  poster?: string;
  background?: string;
  genre?: string[];
  genres?: string[];
  trailerStreams?: Array<{ ytId?: string; title?: string }>;
  trailers?: Array<{ source?: string; type?: string }>;
  videos?: Array<{ id?: string; season?: number; episode?: number; released?: string; title?: string }>;
};

function extractImdbId(id: string): string | null {
  if (id.startsWith("tt")) return id;
  return null;
}

function synthId(name: string): number {
  let h = 5381;
  for (let i = 0; i < name.length; i++) h = ((h << 5) + h) ^ name.charCodeAt(i);
  return -(Math.abs(h) || 1);
}

function people(arr: string[] | undefined): PersonRef[] {
  const seen = new Set<string>();
  const out: PersonRef[] = [];
  for (const name of arr ?? []) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push({ id: synthId(name), name });
  }
  return out;
}

function toDetail(m: CinemetaMeta, kind: "movie" | "tv"): TmdbDetail {
  const cast: CastEntry[] = (m.cast ?? []).map((name, i) => ({
    id: synthId(name),
    name,
    character: "",
    profilePath: null,
    order: i,
  }));
  const directors = people(m.director);
  const writers = people(m.writer);
  const genres = m.genre ?? m.genres ?? [];
  const trailerCandidates = (m.trailerStreams ?? [])
    .map((t) => t.ytId)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const trailerYtId = trailerCandidates[0] ?? null;
  const year =
    m.year != null
      ? String(m.year)
      : typeof m.releaseInfo === "string"
        ? m.releaseInfo.slice(0, 4)
        : typeof m.releaseInfo === "number"
          ? String(m.releaseInfo)
          : m.released
            ? m.released.slice(0, 4)
            : undefined;

  return {
    kind,
    id: m.moviedb_id ?? 0,
    imdbId: m.imdb_id ?? (m.id?.startsWith("tt") ? m.id : null),
    title: m.name ?? "",
    originalTitle: m.name ?? "",
    tagline: "",
    overview: m.description ?? "",
    poster: m.poster,
    backdrop: m.background,
    logo: m.logo,
    year,
    rating: m.imdbRating,
    voteCount: 0,
    runtime: m.runtime,
    status: "",
    genres,
    originalLanguage: "",
    spokenLanguages: [],
    productionCountries: m.country ? m.country.split(",").map((s) => s.trim()).filter(Boolean) : [],
    productionCompanies: [],
    networks: [],
    productionCompaniesRich: [],
    productionCountriesRich: [],
    spokenLanguagesRich: [],
    networksRich: [],
    trailerYtId,
    trailerCandidates,
    extraVideos: [],
    gallery: { backdrops: [], posters: [], logos: [] },
    cast,
    crew: [],
    directors,
    writers,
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
    firstAirDate: m.released?.slice(0, 10),
    lastAirDate: undefined,
    releaseDate: m.released?.slice(0, 10),
    lastEpisodeAir: undefined,
    budget: undefined,
    revenue: undefined,
    homepage: undefined,
  };
}

/** What Cinemeta says about a title, and what is like it: that is a question of
 *  its own, which the page does not wait for. */
export async function cinemetaDetails(meta: Meta): Promise<{ detail: TmdbDetail; later: Array<Promise<Partial<TmdbDetail>>> } | null> {
  const imdbId = extractImdbId(meta.id);
  if (!imdbId) return null;
  const type = meta.type === "series" ? "series" : "movie";
  const m = (await titleMeta(type, imdbId).catch(() => null)) as CinemetaMeta | null;
  if (!m) return null;
  const genre = (m.genre ?? m.genres ?? [])[0];
  const alike = async (): Promise<Partial<TmdbDetail>> => {
    const list = await kept(`cinemeta top ${type} ${genre}`, async () => {
      const top = await (type === "movie" ? topMovies : topSeries)(genre);
      return top.length > 0 ? top : null;
    });
    return { similar: (list ?? []).filter((r) => r.id !== imdbId).slice(0, 30) };
  };
  return { detail: toDetail(m, type === "series" ? "tv" : "movie"), later: genre ? [alike()] : [] };
}
