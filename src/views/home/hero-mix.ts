import { anilistRequest } from "@/lib/anilist/client";
import { hasArabic } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { tmdbDiscover, tmdbTrending } from "@/lib/providers/tmdb/tmdb-catalogs";
import { effectiveTmdbLanguage, get, IMG } from "@/lib/providers/tmdb/tmdb-client";
import { translateSynopsisToArabic } from "@/lib/subtitles/ai-translate";

/** Only titles first released within this window make the home banner. */
export const HERO_MAX_AGE_DAYS = 730; // 2 years
/** The banner list is rebuilt this often while Harbor stays open. */
export const HERO_REFRESH_MS = 6 * 60 * 60 * 1000;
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
 *  of at least 1920 px and a synopsis. Before that the list is a first look, made
 *  of what TMDB's lists already say about each title. */
export type HeroMix = { general: Meta[]; anime: Meta[]; done: boolean };

type Build = { at: number; latest: HeroMix | null; subs: Set<(mix: HeroMix) => void> };
const builds = new Map<string, Build>();

/** Calls back with the mix now and whenever it improves; returns the way to stop.
 *  Built once and reused (coming back home keeps the same banner) until it is
 *  HERO_REFRESH_MS old; then the next call builds a fresh one. */
export function watchHeroMix(
  key: string | undefined,
  withAnime: boolean,
  geminiKey: string,
  onMix: (mix: HeroMix) => void,
): () => void {
  const k = `${key ?? ""}|${withAnime}|${geminiKey ? 1 : 0}|${effectiveTmdbLanguage()}`;
  let build = builds.get(k);
  if (!build || Date.now() - build.at >= HERO_REFRESH_MS) {
    const fresh: Build = { at: Date.now(), latest: null, subs: new Set() };
    builds.set(k, fresh);
    build = fresh;
    const publish = (mix: HeroMix) => {
      fresh.latest = mix;
      for (const s of [...fresh.subs]) s(mix);
    };
    void buildHeroMix(key, withAnime, geminiKey, publish)
      .catch(() => publish({ general: [], anime: [], done: true }))
      .then(() => {
        const last = fresh.latest;
        if (!last?.general.length && !last?.anime.length) builds.delete(k); // retry later
      });
  }
  const { subs, latest } = build;
  subs.add(onMix);
  if (latest) onMix(latest);
  return () => void subs.delete(onMix);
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

function cleanSynopsis(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\(Source:[^)]*\)/gi, "")
    .replace(/\[Written by[^\]]*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

const LONG_ENOUGH = 40;

/** Synopsis in the app's language (the lists carry it); then English; then
 *  (anime) AniList. */
async function heroSynopsis(key: string, kind: "movie" | "tv", id: string, m: Meta, anime: boolean): Promise<string | undefined> {
  const localText = cleanSynopsis(m.description);
  if (localText.length >= LONG_ENOUGH) return localText;
  type EnDetail = { overview?: string; title?: string; name?: string; original_title?: string; original_name?: string };
  const en = await get<EnDetail>(key, `${kind}/${id}`, { language: "en-US" }).catch(() => null);
  let foreign = cleanSynopsis(en?.overview);
  if (foreign.length < LONG_ENOUGH && anime) {
    const titles = [...new Set([en?.title, en?.name, en?.original_title, en?.original_name, m.name])].filter(
      (x): x is string => !!x,
    );
    for (const search of titles) {
      const data = await anilistRequest<{
        Media: { description: string | null; startDate: { year: number | null } | null } | null;
      }>(SYNOPSIS_QUERY, { search }, undefined, true).catch(() => null);
      // a search can land on another show with a similar name: the years must agree
      const year = parseInt(String(m.releaseDate ?? m.releaseInfo ?? "").slice(0, 4), 10);
      const found = data?.Media?.startDate?.year;
      if (Number.isFinite(year) && found && Math.abs(found - year) > 1) continue;
      foreign = cleanSynopsis(data?.Media?.description);
      if (foreign.length >= LONG_ENOUGH) break;
    }
  }
  return foreign.length >= LONG_ENOUGH ? foreign : localText || undefined;
}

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

/** Limits for a slow network: per list, per title, and for checking them all. */
const LISTS_MS = 6000;
const TITLE_MS = 8000;
const CHECK_MS = 20_000;

async function buildHeroMix(
  key: string | undefined,
  withAnime: boolean,
  geminiKey: string,
  publish: (mix: HeroMix) => void,
): Promise<void> {
  if (!key) return publish({ general: [], anime: [], done: true });
  const since = isoDay(Date.now() - HERO_MAX_AGE_DAYS * DAY);
  let general: Meta[] = [];
  let anime: Meta[] = [];
  let looked = false;
  const usable = (m: Meta) => !!m.background && !!m.name && isRecent(m);
  const take = async (list: Promise<Meta[]>, isAnime: boolean) => {
    const got = (await list).filter(usable);
    if (isAnime) anime = uniq([...anime, ...got]);
    else general = uniq([...general, ...got.filter((m) => !looksAnime(m))]);
    if (looked || !general.length) return;
    looked = true;
    publish(firstLook());
  };
  const firstLook = (): HeroMix => ({
    general: launchOrder(general).slice(0, HERO_PER_KIND),
    anime: launchOrder(anime).slice(0, HERO_PER_KIND),
    done: false,
  });
  const animeSearch = (kind: "movie" | "tv", date: string) =>
    tmdbDiscover(key, kind, {
      with_genres: "16",
      with_original_language: "ja",
      [`${date}.gte`]: since,
      "vote_count.gte": "10",
      sort_by: "popularity.desc",
    });
  await Promise.all(
    [
      take(tmdbTrending(key, "movie", "week", 1), false),
      take(tmdbTrending(key, "tv", "week", 1), false),
      take(tmdbTrending(key, "movie", "week", 2), false),
      take(tmdbTrending(key, "tv", "week", 2), false),
      ...(withAnime
        ? [take(animeSearch("tv", "first_air_date"), true), take(animeSearch("movie", "primary_release_date"), true)]
        : []),
    ].map((p) => within(p, LISTS_MS)),
  );
  if (!general.length && !anime.length) return publish({ general: [], anime: [], done: true });
  const first = firstLook();
  publish(first);

  const deadline = Date.now() + CHECK_MS;
  const [g, a] = await Promise.all([
    qualify(key, shuffle(general), HERO_PER_KIND, false, deadline),
    qualify(key, shuffle(anime), HERO_PER_KIND, true, deadline),
  ]);
  // Too slow to check any of them: what the lists said is still a real banner.
  let mix: HeroMix = g.length + a.length >= 2 ? { general: g, anime: a, done: true } : { ...first, done: true };
  publish(mix);

  if (!geminiKey || !effectiveTmdbLanguage().toLowerCase().startsWith("ar")) return;
  // The banner is up; stories that only exist in another language follow.
  for (const m of [...mix.general, ...mix.anime]) {
    if (!m.description || hasArabic(m.description)) continue;
    const ar = await translateSynopsisToArabic(geminiKey, m.description, m.name);
    if (!ar) continue;
    const told = (list: Meta[]) => list.map((x) => (x.id === m.id ? { ...x, description: ar } : x));
    mix = { general: told(mix.general), anime: told(mix.anime), done: true };
    publish(mix);
  }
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
