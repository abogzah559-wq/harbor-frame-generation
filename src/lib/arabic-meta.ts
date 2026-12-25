/**
 * Arabic names and stories for every title, wherever it came from.
 *
 * TMDB rows already arrive in Arabic, but addon rows (Cinemeta and friends),
 * anime rows (Jikan / AniList / Kitsu) and search hits arrive in English.
 * Cards call useArabicMeta(meta): it returns the Arabic version from a cache
 * on disk right away, and fills misses in the background:
 *
 *   1. The name of an anime is written as it is said, from a table or by its
 *      sounds. Nobody's translation of it is used.
 *   2. TMDB in Arabic (needs the user's own TMDB key): official Arabic title
 *      and overview, found by tmdb id, IMDb id, or the anime's IMDb mapping.
 *   3. Whatever is still in another language is translated: stories by Gemini
 *      when the user has a key for it, everything else by Google, which needs
 *      no key.
 *
 * Results are kept and always shown at once. After 30 days a title is looked up
 * again behind the name already on screen.
 */
import { isAnimeId } from "@/lib/anime-id";
import { useEffect, useMemo, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { ask } from "@/lib/providers/tmdb/tmdb-client";
import { animeNameById, animeNameBySound } from "@/lib/anime-names";
import { aniZipById } from "@/lib/providers/anizip";
import { externalToKitsu, kitsuToImdb } from "@/lib/providers/anime-mapping";
import { cleanStory } from "@/lib/clean-story";
import { animeKitsuMeta } from "@/lib/providers/anime-kitsu-addon";
import { whenIdle } from "@/lib/when-idle";
import { googleTranslate, hasArabic, translateBatched } from "@/lib/arabic-text";
import { arabicAwareMatch } from "@/lib/iptv/rtl";

export { googleTranslate, hasArabic };

/** n: Arabic name, said: an anime's was looked for by its sounds, d: Arabic
 *  story, s: there is no story, kept: the start of one whose translation came back as it was, at:
 *  when it was looked up. */
type Entry = { n?: string; said?: boolean; d?: string; s?: boolean; kept?: string; at: number };

const STORE_KEY = "harbor.ar-meta.v1";
const MAX_ENTRIES = 4000;
const TTL_MS = 30 * 24 * 3600 * 1000;
const RETRY_MS = 10 * 60 * 1000;
const MAX_PARALLEL = 12;

let cache: Map<string, Entry> | null = null;
let saveTimer = 0;
const listeners = new Map<string, Set<(withStory: boolean) => void>>();
const inflight = new Map<string, Promise<void>>();
const queue: Array<() => Promise<void>> = [];
let running = 0;
let tmdbKey = "";
let geminiKey = "";

export function setArabicMetaKeys(keys: { tmdb: string; gemini: string }): void {
  tmdbKey = keys.tmdb.trim();
  geminiKey = keys.gemini.trim();
}

function load(): Map<string, Entry> {
  if (cache) return cache;
  cache = new Map();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const obj = JSON.parse(raw) as Record<string, Entry>;
      for (const [k, v] of Object.entries(obj)) if (v && typeof v.at === "number") cache.set(k, v);
    }
  } catch {
    /* start empty */
  }
  return cache;
}

const old = (e: Entry | undefined): boolean => !e || Date.now() - e.at >= TTL_MS;

function scheduleSave(): void {
  if (saveTimer) return;
  saveTimer = window.setTimeout(() => whenIdle(save), 1500);
}

function save(): void {
  saveTimer = 0;
  // Keep the newest entries only.
  const entries = [...load().entries()].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_ENTRIES);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(entries.slice(0, 1000))));
    } catch {
      /* storage full; the in-memory cache still works this session */
    }
  }
}

function notify(key: string, withStory: boolean): void {
  const set = listeners.get(key);
  if (set) for (const l of set) l(withStory);
}

function pump(): void {
  while (running < MAX_PARALLEL && queue.length > 0) {
    const job = queue.shift()!;
    running++;
    void job().finally(() => {
      running--;
      pump();
    });
  }
}

type TmdbHit = { title?: string; name?: string; overview?: string };

/** The IMDb id a title or an anime is known by, if any. */
export async function imdbIdOf(id: string): Promise<string | null> {
  const imdb = id.match(/^(tt\d+)/)?.[1];
  if (imdb) return imdb;
  const anime = id.match(/^(kitsu|mal|anilist|anidb):(\d+)/);
  if (!anime) return null;
  const kitsu =
    anime[1] === "kitsu" ? Number(anime[2]) : await externalToKitsu(anime[1] === "mal" ? "myanimelist" : anime[1], Number(anime[2])).catch(() => null);
  return kitsu ? kitsuToImdb(kitsu).catch(() => null) : null;
}

/** "movie/7" for a title whose id is TMDB's own. */
function tmdbPath(meta: Meta): string | null {
  const own = meta.id.match(/^tmdb:(?:(movie|tv):)?(\d+)/);
  return own && `${own[1] ?? (meta.type === "series" ? "tv" : "movie")}/${own[2]}`;
}

/** null: not on TMDB. undefined: TMDB did not answer. */
async function tmdbArabic(meta: Meta): Promise<{ n?: string; d?: string } | null | undefined> {
  if (!tmdbKey) return null;
  const lang = { language: "ar-SA" };
  const path = tmdbPath(meta);
  if (path) {
    const r = await ask<TmdbHit>(tmdbKey, path, lang).catch(() => undefined);
    return r && { n: r.title ?? r.name, d: r.overview };
  }
  const imdb = await imdbIdOf(meta.id);
  if (!imdb) return null;
  const found = await ask<{ movie_results?: TmdbHit[]; tv_results?: TmdbHit[] }>(
    tmdbKey,
    `find/${imdb}`,
    { external_source: "imdb_id", ...lang },
  ).catch(() => undefined);
  if (!found) return found;
  const hit =
    meta.type === "series"
      ? found.tv_results?.[0] ?? found.movie_results?.[0]
      : found.movie_results?.[0] ?? found.tv_results?.[0];
  return hit ? { n: hit.title ?? hit.name, d: hit.overview } : null;
}

function cacheId(meta: Meta): string {
  return `${meta.type}:${meta.id}`;
}

/** The story in the language it was written in. "": there is none. undefined:
 *  nobody answered. null: it did not come along and there is nobody to ask. */
async function foreignStory(meta: Meta): Promise<string | null | undefined> {
  const given = cleanStory(meta.description);
  if (given) return given;
  const path = tmdbPath(meta);
  if (path && tmdbKey) {
    const r = await ask<TmdbHit>(tmdbKey, path, { language: "en-US" }).catch(() => undefined);
    return r === undefined ? undefined : cleanStory(r?.overview);
  }
  if (!isAnimeId(meta.id)) return null;
  const known = await animeKitsuMeta(meta.id).catch(() => null);
  return known && cleanStory(known.description);
}

/** null: nobody could be reached. */
async function inArabic(story: string, title: string): Promise<string | null> {
  if (geminiKey) {
    const { translateSynopsisToArabic } = await import("@/lib/subtitles/ai-translate");
    const out = await translateSynopsisToArabic(geminiKey, story, title);
    if (hasArabic(out)) return out;
  }
  return googleTranslate(story, "ar");
}

/** Enough of a story to tell it from another one of the same title. */
const startOf = (meta: Meta): string => cleanStory(meta.description).slice(0, 40);

/** A story is known, or known not to exist. One that comes along later counts
 *  more than an answer from before. */
function storyKnown(e: Entry | undefined, meta: Meta): boolean {
  return hasArabic(meta.description) || !!e?.d || (e?.kept !== undefined && e.kept === startOf(meta)) || (!!e?.s && !cleanStory(meta.description));
}

function resolve(meta: Meta, wantStory: boolean): Promise<void> {
  const key = cacheId(meta);
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = new Promise<void>((done) => {
    const job = async () => {
      try {
        const prev = load().get(key);
        // What an old entry says about a missing story is asked again too.
        const entry: Entry = old(prev) ? { n: prev?.n, said: prev?.said, d: prev?.d, at: Date.now() } : { ...prev! };
        let unreachable = false;
        const nameless = !arabicName(meta, entry) || (!hasArabic(meta.name) && nameDue(meta));
        const romaji = nameless ? await romajiOf(meta).catch(() => void (unreachable = true)) : undefined;
        const anime = !!romaji || isAnimeId(meta.id);
        // Drawn, and nobody says that it is Japanese: what it is called is not asked again.
        if (nameless && !anime && !unreachable && isDrawn(meta)) entry.said = true;
        if (old(prev)) {
          const fromTmdb = await tmdbArabic(meta).catch(() => undefined);
          if (fromTmdb === undefined) unreachable = true;
          if (hasArabic(fromTmdb?.n) && !anime) entry.n = fromTmdb!.n!.trim();
          if (hasArabic(fromTmdb?.d)) entry.d = fromTmdb!.d!.trim();
        }
        if (nameless && (anime ? !prev?.said : !entry.n)) {
          const n = await (anime ? animeNameBySound(romaji || meta.name) : translateBatched(meta.name));
          if (n === null) unreachable = true;
          else if (anime) entry.said = true;
          // One that cannot be written stays as it came.
          entry.n = hasArabic(n) ? n! : undefined;
        }
        if (wantStory && !storyKnown(entry, meta)) {
          const story = await foreignStory(meta);
          const d = story && (hasArabic(story) ? story : await inArabic(story, meta.name));
          if (hasArabic(d)) entry.d = d!;
          else if (story === undefined || (story && d === null)) unreachable = true;
          else if (story) entry.kept = startOf(meta);
          else if (story === "") entry.s = true;
        }
        // TMDB or the translation service busy or offline: try again in ten
        // minutes, not in a month.
        if (unreachable) entry.at = Date.now() - TTL_MS + RETRY_MS;
        load().set(key, entry);
        scheduleSave();
      } finally {
        inflight.delete(key);
        notify(key, wantStory);
        done();
      }
    };
    // A story is read now; the names of the rows can wait their turn.
    if (wantStory) queue.unshift(job);
    else queue.push(job);
    pump();
  });
  inflight.set(key, p);
  return p;
}

/** The Arabic name known so far. What versions before 21 kept for the anime of
 *  the anime sites is a translation: it is looked up anew. */
function arabicName(meta: Meta, e: Entry | undefined): string | undefined {
  const anime = animeNameById(meta.id);
  if (anime) return anime;
  if (hasArabic(meta.name)) return meta.name;
  return isAnimeId(meta.id) && !e?.said ? undefined : e?.n;
}

/** Its name is to be looked up, or looked up again. */
function nameDue(meta: Meta): boolean {
  if (animeNameById(meta.id)) return false;
  const e = load().get(cacheId(meta));
  return old(e) || (isDrawn(meta) && !!e?.n && !e.said);
}

/** An anime, or a cartoon: the film sites do not tell them apart. */
const isDrawn = (meta: Meta): boolean => isAnimeId(meta.id) || !!meta.genres?.some((g) => /^(anim|رسوم|أنمي)/i.test(g));

/** The Japanese name in Latin letters, of an anime of any site. Rejects when it
 *  could not be asked for. */
async function romajiOf(meta: Meta): Promise<string | undefined> {
  if (meta.romaji) return meta.romaji;
  return isDrawn(meta) ? (await aniZipById(meta.id))?.titles?.["x-jat"] : undefined;
}

function needsWork(meta: Meta, withStory: boolean): boolean {
  if (!meta?.id || !meta.name) return false;
  return !hasArabic(meta.name) || !!animeNameById(meta.id) || (withStory && !hasArabic(meta.description));
}

/** The Arabic version of a meta from the cache, or the meta itself. */
export function arabicMetaNow(meta: Meta): Meta {
  if (!needsWork(meta, true)) return meta;
  const e = load().get(cacheId(meta));
  const name = arabicName(meta, e) ?? meta.name;
  const description = !hasArabic(meta.description) && e?.d ? e.d : meta.description;
  if (name === meta.name && description === meta.description) return meta;
  // An Arabic name does not say what the files are called.
  const releaseTitle = meta.releaseTitle ?? (hasArabic(meta.name) ? undefined : meta.name);
  return name === meta.name ? { ...meta, description } : { ...meta, name, ...(releaseTitle && { releaseTitle }), description };
}

/** Whether a title answers what is typed into the search field of a list: by the
 *  name on its card or by its own. */
export const titleHas = (meta: Meta, typed: string): boolean =>
  arabicAwareMatch(`${arabicMetaNow(meta).name ?? ""}\n${meta.name ?? ""}`, typed.trim().toLowerCase());

/** Titles in the order of the names on their cards. */
export const byShownName = (a: Meta, b: Meta): number =>
  (arabicMetaNow(a).name ?? "").localeCompare(arabicMetaNow(b).name ?? "", "ar", { sensitivity: "base", numeric: true });

const storySettled = (meta: Meta): boolean => storyKnown(load().get(cacheId(meta)), meta);

/** Looks the title's story up in Arabic; null when there is none to be had now. */
export async function arabicStory(meta: Meta): Promise<string | null> {
  // What is being looked up can be the name only, or a story whose text had not
  // come yet.
  await inflight.get(cacheId(meta));
  if (!storySettled(meta)) await resolve(meta, true);
  const story = arabicMetaNow(meta).description;
  return hasArabic(story) ? story! : null;
}

/**
 * The meta with its Arabic name (and Arabic story when `withStory`), updating
 * the component once the lookup finishes. Cards only show names, so they
 * leave `withStory` off and no story is translated for them.
 */
export function useArabicMeta<T extends Meta | null | undefined>(meta: T, withStory = false): T {
  const [, bump] = useState(0);
  const id = meta ? cacheId(meta) : "";
  // The story often comes later than the title.
  const told = withStory && !!meta?.description;
  useEffect(() => {
    if (!meta || !needsWork(meta, withStory)) return;
    const needStory = () => withStory && !storySettled(meta);
    const onChange = (withStory: boolean) => {
      bump((n) => n + 1);
      // That was a card asking for the name only.
      if (!withStory && needStory()) void resolve(meta, true);
    };
    let set = listeners.get(id);
    if (!set) {
      set = new Set();
      listeners.set(id, set);
    }
    set.add(onChange);
    if (needStory()) void arabicStory(meta);
    else if (nameDue(meta)) void resolve(meta, withStory);
    return () => {
      const s = listeners.get(id);
      s?.delete(onChange);
      if (s && s.size === 0) listeners.delete(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, withStory, told]);
  if (!meta) return meta;
  return arabicMetaNow(meta) as T;
}

/** How long a page waits for a story in Arabic. */
const STORY_WAIT_MS = 5000;

/** The title's story in Arabic. `pending`: it is being looked up, and there is
 *  nothing to show yet. The text it came with stands in only when nobody could
 *  be reached. */
export function useArabicStory(meta: Meta): { story: string | undefined; pending: boolean } {
  // A text that comes after the title is a new question.
  const id = `${cacheId(meta)}\n${meta.description ?? ""}`;
  const [asked, setAsked] = useState("");
  const { description } = useArabicMeta(meta, true);
  useEffect(() => {
    let alive = true;
    const over = () => alive && setAsked(id);
    const enough = window.setTimeout(over, STORY_WAIT_MS);
    void arabicStory(meta).then(over);
    return () => {
      alive = false;
      window.clearTimeout(enough);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (hasArabic(description)) return { story: description, pending: false };
  const over = asked === id || storySettled(meta);
  return { story: over ? cleanStory(description) || undefined : undefined, pending: !over };
}

/**
 * Those of the titles that have their story in Arabic, in the order given.
 * `waiting`: some are still being looked up.
 */
export function useToldInArabic(metas: Meta[], on = true): { told: Meta[]; waiting: boolean } {
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!on) return;
    let alive = true;
    for (const m of metas) {
      if (storySettled(m)) continue;
      void arabicStory(m).then(() => alive && setAsked((s) => (s.has(cacheId(m)) ? s : new Set(s).add(cacheId(m)))));
    }
    return () => {
      alive = false;
    };
  }, [metas, on]);
  return useMemo(
    () => ({
      told: metas.map(arabicMetaNow).filter((m) => hasArabic(m.description)),
      waiting: on && metas.some((m) => !storySettled(m) && !asked.has(cacheId(m))),
    }),
    [metas, asked, on],
  );
}
