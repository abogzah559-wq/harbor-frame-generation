const FANART = "https://webservice.fanart.tv/v3";

type ArtItem = { id?: string; url?: string; lang?: string; likes?: string };

type FanartMovie = {
  hdmovielogo?: ArtItem[];
  movielogo?: ArtItem[];
  movieposter?: ArtItem[];
  moviebackground?: ArtItem[];
  moviethumb?: ArtItem[];
  movieart?: ArtItem[];
  moviedisc?: ArtItem[];
  moviebanner?: ArtItem[];
};

type FanartTv = {
  hdtvlogo?: ArtItem[];
  clearlogo?: ArtItem[];
  tvthumb?: ArtItem[];
  showbackground?: ArtItem[];
  hdclearart?: ArtItem[];
  clearart?: ArtItem[];
  tvbanner?: ArtItem[];
  tvposter?: ArtItem[];
  characterart?: ArtItem[];
  seasonposter?: ArtItem[];
  seasonbanner?: ArtItem[];
  seasonthumb?: ArtItem[];
};

const cache = new Map<string, { v: unknown; t: number }>();
const TTL = 6 * 60 * 60 * 1000;

/** The key is refused: it has nothing for this user. */
const NOTHING = [401, 403, 404];

/** Rejects when the service cannot be asked: null is its answer that it has nothing. */
async function get<T>(key: string, path: string): Promise<T | null> {
  if (!key) return null;
  const url = `${FANART}${path}?api_key=${encodeURIComponent(key)}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < TTL) return hit.v as T;
  const r = await fetch(url);
  if (!r.ok && !NOTHING.includes(r.status)) throw new Error(`fanart.tv HTTP ${r.status}`);
  const j = r.ok ? ((await r.json()) as T) : null;
  cache.set(url, { v: j, t: Date.now() });
  return j;
}

function rankItems(items: ArtItem[] | undefined): ArtItem[] {
  if (!items?.length) return [];
  return [...items].sort((a, b) => {
    const al = a.lang === "en" ? 1 : a.lang === "00" ? 0.5 : 0;
    const bl = b.lang === "en" ? 1 : b.lang === "00" ? 0.5 : 0;
    if (al !== bl) return bl - al;
    return Number(b.likes ?? 0) - Number(a.likes ?? 0);
  });
}

function pickEnglish(items: ArtItem[] | undefined): string | undefined {
  return rankItems(items)[0]?.url;
}

/** The ones without writing first, then the best liked. */
function pickBackdrops(items: ArtItem[] | undefined): string[] {
  const written = (i: ArtItem) => (i.lang && i.lang !== "00" ? 1 : 0);
  return [...(items ?? [])]
    .sort((a, b) => written(a) - written(b) || Number(b.likes ?? 0) - Number(a.likes ?? 0))
    .flatMap((i) => i.url ?? []);
}

export type FanartArt = {
  logo?: string;
  backdrop?: string;
  backdrops: string[];
  poster?: string;
  banner?: string;
  thumb?: string;
};

export async function fanartMovie(key: string, tmdbId: number): Promise<FanartArt | null> {
  const j = await get<FanartMovie>(key, `/movies/${tmdbId}`);
  if (!j) return null;
  const backdrops = pickBackdrops(j.moviebackground);
  return {
    logo: pickEnglish(j.hdmovielogo) ?? pickEnglish(j.movielogo),
    backdrop: backdrops[0],
    backdrops,
    poster: pickEnglish(j.movieposter),
    banner: pickEnglish(j.moviebanner),
    thumb: pickEnglish(j.moviethumb),
  };
}

export async function fanartTv(key: string, tvdbId: number): Promise<FanartArt | null> {
  const j = await get<FanartTv>(key, `/tv/${tvdbId}`);
  if (!j) return null;
  const backdrops = pickBackdrops(j.showbackground);
  return {
    logo: pickEnglish(j.hdtvlogo) ?? pickEnglish(j.clearlogo),
    backdrop: backdrops[0],
    backdrops,
    poster: pickEnglish(j.tvposter),
    banner: pickEnglish(j.tvbanner),
    thumb: pickEnglish(j.tvthumb),
  };
}
