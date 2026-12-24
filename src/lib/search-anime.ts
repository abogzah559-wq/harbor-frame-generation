import { fetchAnilistByIds } from "@/lib/anilist/browse";
import { anilistMediaToMeta } from "@/lib/anilist/to-meta";
import { animeByName, animeNameById } from "@/lib/anime-names";
import { googleTranslate, hasArabic } from "@/lib/arabic-text";
import type { Meta } from "@/lib/cinemeta";
import { jikanReachable } from "@/lib/providers/jikan";
import { safeFetch } from "@/lib/safe-fetch";

/** of each of the two sources */
const MOST = 8;
/** Once there is a hit by its name, MyAnimeList's have this much longer to come. */
const MORE_MS = 1500;

export type AnimeHit = {
  meta: Meta;
  /** every name the title is known by, for matching */
  names: string[];
};

type JikanAnime = {
  mal_id: number;
  type?: string;
  title?: string;
  title_english?: string;
  year?: number | null;
  aired?: { from?: string };
  images?: { jpg?: { large_image_url?: string; image_url?: string } };
  trailer?: { images?: { maximum_image_url?: string } };
  synopsis?: string;
  score?: number;
};

const real = (names: Array<string | null | undefined>) => names.flatMap((n) => n?.trim() || []);

async function onJikan(q: string): Promise<AnimeHit[]> {
  if (q.length < 2 || !(await jikanReachable())) return [];
  try {
    const url = `https://api.jikan.moe/v4/anime?q=${encodeURIComponent(q)}&order_by=popularity&sort=asc&limit=${MOST}&sfw=true`;
    const res = await safeFetch(url);
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: JikanAnime[] };
    return (data.data ?? []).flatMap((a) => {
      const names = real([a.title_english, a.title]);
      if (names.length === 0) return [];
      const year = a.year ?? a.aired?.from?.slice(0, 4);
      const meta: Meta = {
        id: `mal:${a.mal_id}`,
        type: a.type === "Movie" ? "movie" : "series",
        name: names[0],
        romaji: a.title,
        poster: a.images?.jpg?.large_image_url ?? a.images?.jpg?.image_url,
        background: a.trailer?.images?.maximum_image_url,
        description: a.synopsis,
        releaseInfo: year ? String(year) : undefined,
        imdbRating: a.score ? a.score.toFixed(1) : undefined,
      };
      return { meta, names };
    });
  } catch {
    return [];
  }
}

const asked = new Map<number, AnimeHit>();

/** Those that Harbor shows under the name typed: no other site knows that name. */
export async function animeNamed(typed: string): Promise<AnimeHit[]> {
  if (!hasArabic(typed) || typed.length < 3) return [];
  const ids = animeByName(typed, MOST);
  const missing = ids.filter((id) => !asked.has(id));
  if (missing.length > 0) {
    for (const media of await fetchAnilistByIds(missing).catch(() => [])) {
      const meta = anilistMediaToMeta(media);
      if (meta) asked.set(media.id, { meta, names: real([animeNameById(`anilist:${media.id}`), media.title.english, media.title.romaji]) });
    }
  }
  return ids.flatMap((id) => asked.get(id) ?? []);
}

/** What is typed in Arabic, in English for the sites that know no other names. */
export async function inEnglish(typed: string): Promise<string> {
  if (!hasArabic(typed)) return typed;
  const en = await googleTranslate(typed, "en").catch(() => "");
  return en && !hasArabic(en) ? en : typed;
}

export async function searchAnime(query: string, english = inEnglish(query.trim()), named = animeNamed(query.trim())): Promise<AnimeHit[]> {
  const asked = english.then(onJikan);
  const own = await named;
  const found = own.length === 0 ? await asked : await Promise.race([asked, new Promise<AnimeHit[]>((none) => setTimeout(none, MORE_MS, []))]);
  const known = new Set(own.map((h) => h.meta.id));
  return [...own, ...found.filter((h) => !known.has(h.meta.id))].slice(0, 12);
}
