import { isAnimeEpisode } from "@/lib/anime-id";
import { safeFetch as fetch } from "@/lib/safe-fetch";
import { readResumeEntry } from "@/lib/resume";
import { isDetectedAnime } from "./anime-detect";

const API = "https://api.strem.io/api";

const CW_FINISHED_RATIO = 0.9;

export type User = {
  _id: string;
  email: string;
  fullname?: string;
  avatar?: string;
};

export type LibraryItem = {
  _id: string;
  type: string;
  name: string;
  poster?: string;
  background?: string;
  state?: {
    timeOffset: number;
    duration: number;
    season?: number;
    episode?: number;
    timeWatched?: number;
    flaggedWatched?: number;
    watched?: string;
    video_id?: string;
    lastWatched?: string;
  };
  removed: boolean;
  temp: boolean;
  _ctime: string;
  _mtime: string;
  external?: "simkl";
  isAnime?: boolean;
  upNext?: boolean;
  /** The finished season this card goes on from, when the next one is a title of its own. */
  follows?: LibraryItem;
  local?: boolean;
  manualWatched?: boolean;
};

export function libraryMetaType(t: string): import("@/lib/cinemeta").MetaType {
  return t === "series" || t === "channel" || t === "tv" || t === "anime" || t === "other"
    ? t
    : "movie";
}

export function isAnimeCwItem(i: LibraryItem): boolean {
  return i._id.startsWith("kitsu:") || i._id.startsWith("mal:") || i.isAnime === true || isDetectedAnime(i._id);
}

export function episodeFromVideoId(
  videoId: string | undefined | null,
): { season: number; episode: number } | null {
  if (!videoId) return null;
  const parts = videoId.split(":");
  if (parts.length < 3) return null;
  const season = Number(parts[parts.length - 2]);
  const episode = Number(parts[parts.length - 1]);
  if (!Number.isInteger(season) || !Number.isInteger(episode) || season < 0 || episode < 0) {
    return null;
  }
  return { season, episode };
}

function resumeForItem(i: LibraryItem): { ms: number; t: number } | null {
  const vid = i.state?.video_id ?? "";
  const kitsuThreeSeg = isAnimeEpisode(i._id, vid);
  const se = kitsuThreeSeg ? null : episodeFromVideoId(i.state?.video_id);
  const season = i.state?.season ?? (kitsuThreeSeg ? 1 : se?.season);
  const episode = i.state?.episode ?? (kitsuThreeSeg ? Number(vid.split(":")[2]) : se?.episode);
  return readResumeEntry(i._id, season, episode);
}

/** When it was last watched. `_mtime` alone does not say it: it also moves when
 *  the bookmark is put on or taken off. NaN when there is no date at all. */
export function lastWatchedAt(i: LibraryItem): number {
  return Date.parse(i.state?.lastWatched ?? i._mtime ?? "");
}

export function cwSortKey(i: LibraryItem): number {
  const fromState = lastWatchedAt(i);
  if (Number.isFinite(fromState)) return fromState;
  return resumeForItem(i)?.t ?? 0;
}

/** Saved by the user. What Stremio keeps only because it was played is `temp`. */
export function isBookmarked(i: { removed?: boolean; temp?: boolean }): boolean {
  return !i.removed && !i.temp;
}

export function isCwMember(i: LibraryItem): boolean {
  if (i.removed && !i.temp) return false;
  if (!i.state) {
    const local = resumeForItem(i)?.ms ?? 0;
    return local > 0;
  }
  if (i.state.timeOffset > 0) return true;
  if ((i.state.flaggedWatched ?? 0) > 0) return false;
  const local = resumeForItem(i)?.ms ?? 0;
  if (local <= 0) return false;
  const duration = i.state.duration ?? 0;
  if (duration > 0 && local / duration >= CW_FINISHED_RATIO) return false;
  return true;
}

async function call<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message ?? "Request failed");
  return json.result as T;
}

export function login(email: string, password: string) {
  return call<{ authKey: string; user: User }>("login", {
    email,
    password,
    facebook: false,
  });
}

export function getUser(authKey: string) {
  return call<User>("getUser", { authKey });
}

export async function library(authKey: string): Promise<LibraryItem[]> {
  const ids = await call<Array<[string, string]>>("datastoreMeta", {
    authKey,
    collection: "libraryItem",
  });
  if (!ids?.length) return [];
  return call<LibraryItem[]>("datastoreGet", {
    authKey,
    collection: "libraryItem",
    ids: ids.map(([id]) => id),
    all: true,
  });
}

export async function libraryGet(authKey: string, ids: string[]): Promise<LibraryItem[]> {
  const items = await call<unknown>("datastoreGet", {
    authKey,
    collection: "libraryItem",
    ids,
    all: false,
  });
  if (!Array.isArray(items)) throw new Error("The library was not read");
  return (items as LibraryItem[]).filter((it) => ids.includes(it._id));
}

/** Null when the library does not have it. Throws when that is not known: whoever
 *  writes the item back must not take an answer that never came for an empty one. */
export async function libraryGetOne(authKey: string, id: string): Promise<LibraryItem | null> {
  return (await libraryGet(authKey, [id]))[0] ?? null;
}

async function libraryPutAll(authKey: string, changes: LibraryItem[]): Promise<void> {
  await call<unknown>("datastorePut", { authKey, collection: "libraryItem", changes });
}

export function libraryPut(authKey: string, item: LibraryItem): Promise<void> {
  return libraryPutAll(authKey, [item]);
}

export async function removeStremioLibraryItem(authKey: string, id: string): Promise<void> {
  const item = await libraryGetOne(authKey, id);
  if (!item) return;
  await libraryPut(authKey, {
    ...item,
    removed: true,
    temp: false,
    _mtime: new Date().toISOString(),
  });
}

export const CLOUD_OK = /^(tt\d|kitsu:|mal:|anilist:|anidb:|tmdb:)/;

export function cloudWriteId(metaId: string, resolved: string | null, verified: boolean): string | null {
  if (metaId.startsWith("tt")) return metaId;
  if (verified && resolved && resolved.startsWith("tt")) return resolved;
  return CLOUD_OK.test(metaId) ? metaId : null;
}

export async function saveStremioBookmark(
  authKey: string,
  id: string,
  input: { type?: string; name?: string; poster?: string },
): Promise<void> {
  const now = new Date().toISOString();
  const existing = await libraryGetOne(authKey, id);
  if (existing) {
    await libraryPut(authKey, { ...existing, removed: false, temp: false, _mtime: now });
    return;
  }
  const type =
    input.type === "series" || input.type === "tv" || input.type === "channel" ? "series" : "movie";
  const item = {
    _id: id,
    name: input.name ?? "",
    type,
    poster: input.poster ?? null,
    posterShape: "poster",
    removed: false,
    temp: false,
    _ctime: now,
    _mtime: now,
    state: {
      lastWatched: null,
      timeWatched: 0,
      timeOffset: 0,
      overallTimeWatched: 0,
      timesWatched: 0,
      flaggedWatched: 0,
      duration: 0,
      video_id: null,
      watched: null,
      lastVidReleased: null,
      noNotif: false,
    },
    behaviorHints: { defaultVideoId: null, featuredVideoId: null, hasScheduledVideos: false },
  };
  await libraryPut(authKey, item as unknown as LibraryItem);
}

const PUT_AT_ONCE = 100;

/** Takes the bookmark off all of these. What was watched stays in the history,
 *  with its marks and the place where it stopped. `left`: the ids that are still
 *  bookmarked. When the library could not be read, `seen` is false and they are
 *  all there, also those it never had. */
export async function removeStremioBookmarks(authKey: string, ids: string[]): Promise<{ left: string[]; seen: boolean }> {
  if (ids.length === 0) return { left: [], seen: true };
  const items = await libraryGet(authKey, ids).catch(() => null);
  if (!items) return { left: ids, seen: false };
  const saved = items.filter((it) => !it.removed);
  const now = new Date().toISOString();
  for (let i = 0; i < saved.length; i += PUT_AT_ONCE) {
    const changes = saved
      .slice(i, i + PUT_AT_ONCE)
      .map((it) => ({ ...it, removed: true, temp: hasHistory(it), _mtime: now }));
    try {
      await libraryPutAll(authKey, changes);
    } catch {
      return { left: saved.slice(i).map((it) => it._id), seen: true };
    }
  }
  return { left: [], seen: true };
}

function hasHistory({ state }: LibraryItem): boolean {
  return !!state && ((state.timeOffset ?? 0) > 0 || (state.flaggedWatched ?? 0) > 0 || !!state.watched);
}
