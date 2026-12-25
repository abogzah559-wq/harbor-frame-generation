import { kept } from "@/lib/kept-answers";

const HOST = "https://anime-kitsu.strem.fun";

export type AnimeKitsuVideo = {
  id: string;
  title: string;
  released?: string;
  season: number;
  episode: number;
  thumbnail?: string;
  overview?: string;
  imdb_id?: string;
  imdbSeason?: number;
  imdbEpisode?: number;
};

export type AnimeKitsuMeta = {
  id: string;
  type: "series" | "movie";
  name: string;
  poster?: string;
  background?: string;
  logo?: string;
  description?: string;
  releaseInfo?: string;
  imdbRating?: string;
  imdb_id?: string;
  videos: AnimeKitsuVideo[];
};

type AddonMetaResponse = {
  meta?: {
    id?: string;
    type?: string;
    name?: string;
    poster?: string;
    background?: string;
    logo?: string;
    description?: string;
    releaseInfo?: string;
    imdbRating?: string;
    imdb_id?: string;
    videos?: AnimeKitsuVideo[];
  };
};

/** Rejects when the addon cannot be asked: null is its answer that it does not know the anime. */
export async function animeKitsuMeta(metaId: string, latest = false): Promise<AnimeKitsuMeta | null> {
  if (!metaId.startsWith("kitsu:") && !metaId.startsWith("mal:") && !metaId.startsWith("anilist:") && !metaId.startsWith("anidb:")) {
    return null;
  }
  return kept(`kitsu addon ${metaId}`, async () => {
    const seriesUrl = `${HOST}/meta/series/${encodeURIComponent(metaId)}.json`;
    const movieUrl = `${HOST}/meta/movie/${encodeURIComponent(metaId)}.json`;
    const r = await fetch(seriesUrl);
    const away = (res: Response) => res.status >= 500 || res.status === 429;
    let raw: AddonMetaResponse | null = null;
    if (r.ok) raw = (await r.json()) as AddonMetaResponse;
    if (!raw?.meta || !raw.meta.id) {
      const r2 = await fetch(movieUrl);
      if (away(r) || away(r2)) throw new Error(`Kitsu addon HTTP ${r.status}, ${r2.status}`);
      if (r2.ok) raw = (await r2.json()) as AddonMetaResponse;
    }
    const m = raw?.meta;
    if (!m?.id) return null;
    return {
      id: m.id,
      type: m.type === "movie" ? "movie" : "series",
      name: m.name ?? "",
      poster: m.poster,
      background: m.background,
      logo: m.logo,
      description: m.description,
      releaseInfo: m.releaseInfo,
      imdbRating: m.imdbRating,
      imdb_id: m.imdb_id,
      videos: m.videos ?? [],
    };
  }, latest);
}
