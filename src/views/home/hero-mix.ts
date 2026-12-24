import { anilistRequest } from "@/lib/anilist/client";
import { arabicStory, hasArabic } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { cleanStory } from "@/lib/clean-story";
import { tmdbDiscover, tmdbTrending } from "@/lib/providers/tmdb/tmdb-catalogs";
import { effectiveTmdbLanguage, get, IMG } from "@/lib/providers/tmdb/tmdb-client";

/** Only titles first released within this window make the home banner. */
export const HERO_MAX_AGE_DAYS = 730; // 2 years
/** Backdrops narrower than this look soft on the full-width banner. */
const HERO_MIN_WIDTH = 1920;
/** Enough qualified titles of each kind for the banner (it shows 8). */
const HERO_PER_KIND = 6;
const DAY = 24 * 60 * 60 * 1000;

const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Released within the window, and already out. */
export function isRecent(m: Meta, now = Date.now()): boolean {
  const since = now - HERO_MAX_AGE_DAYS * DAY;
  const d = m.releaseDate ? Date.parse(m.releaseDate) : NaN;
  if (Number.isFinite(d)) return d >= since && d <= now;
  const y = parseInt(String(m.releaseInfo ?? "").slice(0, 4), 10);
  if (!Number.isFinite(y)) return false;
  // a bare year: count it when the year overlaps the window
  return y >= new Date(since).getFullYear() && y <= new Date(now).getFullYear();
}

export function looksAnime(m: Meta): boolean {
  return m.originalLanguage === "ja" && !!m.genres?.some((g) => /anim/i.test(g));
}

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function uniq(list: Meta[]): Meta[] {
  const seen = new Set<string>();
  return list.filter((m) => {
    if (!m?.id || seen.has(m.id) || !(m.background || m.poster)) return false;
    seen.add(m.id);
    return true;
  });
}

/** film/series, anime, film/series, anime … (falls back to whichever pool has items left). */
export function interleaveHero(general: Meta[], anime: Meta[], count: number): Meta[] {
  const out: Meta[] = [];
  const seen = new Set<string>();
  let g = 0;
  let a = 0;
  const take = (pool: Meta[], idx: number): [Meta | null, number] => {
    while (idx < pool.length && seen.has(pool[idx].id)) idx++;
    return idx < pool.length ? [pool[idx], idx + 1] : [null, idx];
  };
  while (out.length < count) {
    const wantAnime = out.length % 2 === 1;
    let pick: Meta | null;
    if (wantAnime) {
      [pick, a] = take(anime, a);
      if (!pick) [pick, g] = take(general, g);
    } else {
      [pick, g] = take(general, g);
      if (!pick) [pick, a] = take(anime, a);
    }
    if (!pick) break;
    seen.add(pick.id);
    out.push(pick);
  }
  return out;
}

/** Recent popular films and series plus recent anime from TMDB, each shuffled
 *  (a new order every build). `done`: every title has a sharp, text-free backdrop
 *  of at least 1920 px. Before that the list is a first look, made of what TMDB's
 *  lists already say about each title. A title without its story in Arabic is in
 *  neither. A mix that is done and has no titles means that the lists could not
 *  be had so far. */
export type HeroMix = {
  general: Meta[];
  anime: Meta[];
  done: boolean;
  /** by id: the place in this week's list, 1 to 20 */
  places?: ReadonlyMap<string, number>;
};

export function hasTitles(mix: HeroMix | null | undefined): boolean {
  return !!mix && mix.general.length + mix.anime.length > 0;
}

type RawBackdrop = { file_path: string; width?: number; height?: number; iso_639_1?: string | null; vote_average?: number };

/** Best text-free backdrop that is at least HERO_MIN_WIDTH wide. The banner picks
 *  the size to download from the window. */
async function sharpBackdrop(key: string, kind: "movie" | "tv", id: string): Promise<string | undefined> {
  // text-free backdrops only ("null" = no language)
  const data = await get<{ backdrops?: RawBackdrop[] }>(key, `${kind}/${id}/images`, {
    include_image_language: "null",
  }).catch(() => null);
  const best = (data?.backdrops ?? [])
    .filter((b) => b.file_path && !b.iso_639_1 && (b.width ?? 0) >= HERO_MIN_WIDTH)
    .filter((b) => !b.height || Math.abs((b.width ?? 0) / b.height - 16 / 9) < 0.12)
    .sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0))[0];
  return best ? `${IMG}/w780${best.file_path}` : undefined;
}

const SYNOPSIS_QUERY = `query ($search: String) {
  Media(search: $search, type: ANIME) { description(asHtml: false) startDate { year } }
}`;

const LONG_ENOUGH = 40;

/** The story in the app's language: the lists carry it, or one in another language
 *  is put into Arabic. Undefined when there is none to be had. */
async function heroSynopsis(key: string, kind: "movie" | "tv", id: string, m: Meta, anime: boolean): Promise<string | undefined> {
  const listed = cleanStory(m.description);
  const text = listed.length >= LONG_ENOUGH ? listed : (await foreignSynopsis(key, kind, id, m, anime)) || listed;
  if (!text || !wantsArabic() || hasArabic(text)) return text || undefined;
  return (await arabicStory({ ...m, description: text })) ?? undefined;
}

/** TMDB's English one; else, for anime, AniList's. */
async function foreignSynopsis(key: string, kind: "movie" | "tv", id: string, m: Meta, anime: boolean): Promise<string> {
  type EnDetail = { overview?: string; title?: string; name?: string; original_title?: string; original_name?: string };
  const en = await get<EnDetail>(key, `${kind}/${id}`, { language: "en-US" }).catch(() => null);
  const text = cleanStory(en?.overview);
  if (text.length >= LONG_ENOUGH || !anime) return text;
  const titles = [...new Set([en?.title, en?.name, en?.original_title, en?.original_name, m.name])].filter((x): x is string => !!x);
  for (const search of titles) {
    const data = await anilistRequest<{
      Media: { description: string | null; startDate: { year: number | null } | null } | null;
    }>(SYNOPSIS_QUERY, { search }, undefined, true).catch(() => null);
    // a search can land on another show with a similar name: the years must agree
    const year = parseInt(String(m.releaseDate ?? m.releaseInfo ?? "").slice(0, 4), 10);
    const found = data?.Media?.startDate?.year;
    if (Number.isFinite(year) && found && Math.abs(found - year) > 1) continue;
    const told = cleanStory(data?.Media?.description);
    if (told.length >= LONG_ENOUGH) return told;
  }
  return text;
}

/** What a banner tells about its titles is in Arabic, unless the user picked
 *  another language for titles. */
export const wantsArabic = () => effectiveTmdbLanguage().toLowerCase().startsWith("ar");

/** The answer, or null when it takes longer than `ms` (or fails). */
function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    p.then(resolve, () => resolve(null)).finally(() => clearTimeout(timer));
  });
}

/** Checks titles in order (a few at a time) until `want` pass or the time is up:
 *  each gets its sharp backdrop and its synopsis written onto the Meta. */
async function qualify(key: string, list: Meta[], want: number, anime: boolean, deadline: number): Promise<Meta[]> {
  const out: (Meta | null)[] = new Array(list.length).fill(null);
  let next = 0;
  let passed = 0;
  const worker = async () => {
    while (next < list.length && passed < want && Date.now() < deadline) {
      const i = next++;
      const m = list[i];
      const match = m.id.match(/^tmdb:(movie|tv):(\d+)$/);
      if (!match) continue;
      const kind = match[1] as "movie" | "tv";
      const got = await within(
        Promise.all([sharpBackdrop(key, kind, match[2]), heroSynopsis(key, kind, match[2], m, anime)]),
        Math.min(TITLE_MS, deadline - Date.now()),
      );
      if (!got?.[0] || !got[1]) continue;
      out[i] = { ...m, background: got[0], description: got[1] };
      passed++;
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return out.filter((m): m is Meta => !!m);
}

/** Limits for a slow network: for the lists, per title, and for checking them all. */
const LISTS_MS = 6000;
/** When no list came in time: how long the others get after the first late one. */
const LATE_MS = 1500;
const TITLE_MS = 8000;
const CHECK_MS = 20_000;

/** Publishes a mix whenever there is a better one; settles when there is nothing
 *  more to come. */
export async function buildHeroMix(
  key: string,
  withAnime: boolean,
  publish: (mix: HeroMix) => void,
): Promise<void> {
  const since = isoDay(Date.now() - HERO_MAX_AGE_DAYS * DAY);
  let general: Meta[] = [];
  let anime: Meta[] = [];
  let looked = false;
  let arrived = () => {};
  const firstTitles = new Promise<void>((r) => (arrived = r));
  const places = new Map<string, number>();
  const ranked = (list: Promise<Meta[]>) => {
    void list.then((got) => got.forEach((m, i) => places.set(m.id, i + 1)), () => {});
    return list;
  };
  const usable = (m: Meta) => !!m.background && !!m.name && isRecent(m);
  const take = async (list: Promise<Meta[]>, isAnime: boolean) => {
    const got = (await list).filter(usable);
    if (isAnime) anime = uniq([...anime, ...got]);
    else general = uniq([...general, ...got.filter((m) => !looksAnime(m))]);
    if (general.length || anime.length) arrived();
    if (looked || !general.length) return;
    looked = true;
    publish(firstLook());
  };
  const told = (list: Meta[]) => list.filter((m) => !!m.description && (!wantsArabic() || hasArabic(m.description)));
  const firstLook = (): HeroMix => ({
    general: launchOrder(told(general)).slice(0, HERO_PER_KIND),
    anime: launchOrder(told(anime)).slice(0, HERO_PER_KIND),
    done: false,
    places,
  });
  const animeSearch = (kind: "movie" | "tv", date: string) =>
    tmdbDiscover(key, kind, {
      with_genres: "16",
      with_original_language: "ja",
      [`${date}.gte`]: since,
      "vote_count.gte": "10",
      sort_by: "popularity.desc",
    });
  const lists = Promise.allSettled([
    take(ranked(tmdbTrending(key, "movie", "week", 1)), false),
    take(ranked(tmdbTrending(key, "tv", "week", 1)), false),
    take(tmdbTrending(key, "movie", "week", 2), false),
    take(tmdbTrending(key, "tv", "week", 2), false),
    ...(withAnime
      ? [take(animeSearch("tv", "first_air_date"), true), take(animeSearch("movie", "primary_release_date"), true)]
      : []),
  ]);
  await within(lists, LISTS_MS);
  if (!general.length && !anime.length) {
    // The home screen need not wait any longer, but a late list still counts.
    publish({ general, anime, done: true, places });
    await Promise.race([firstTitles, lists]);
    await within(lists, LATE_MS);
    if (!general.length && !anime.length) return;
  }
  const first = firstLook();
  publish(first);

  const deadline = Date.now() + CHECK_MS;
  const [g, a] = await Promise.all([
    qualify(key, shuffle(general), HERO_PER_KIND, false, deadline),
    qualify(key, shuffle(anime), HERO_PER_KIND, true, deadline),
  ]);
  // Too slow to check any of them: what the lists said is still a real banner.
  publish(g.length + a.length >= 2 ? { general: g, anime: a, done: true, places } : { ...first, done: true });
}

/** A random order picked once per launch that stays put while rows keep
 *  loading (a plain shuffle would reorder the banner on every update). */
const LAUNCH_SEED = Math.floor(Math.random() * 0x7fffffff);
function launchRank(id: string): number {
  let h = LAUNCH_SEED ^ 0x9e3779b9;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x85ebca6b) >>> 0;
  return h;
}
export function launchOrder(list: Meta[]): Meta[] {
  return uniq(list).sort((x, y) => launchRank(x.id) - launchRank(y.id));
}
