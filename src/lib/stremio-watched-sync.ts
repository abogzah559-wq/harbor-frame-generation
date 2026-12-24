import type { Meta } from "@/lib/cinemeta";
import { libraryGetOne, libraryPut, type LibraryItem } from "@/lib/stremio";
import { decodeWatchedEpisodes, encodeWatchedEpisodes } from "@/lib/stremio-watched";

type CinemetaVideo = NonNullable<Meta["videos"]>[number];

type FullState = {
  lastWatched: string;
  timeWatched: number;
  timeOffset: number;
  overallTimeWatched: number;
  timesWatched: number;
  flaggedWatched: number;
  duration: number;
  video_id: string | null;
  watched: string | null;
  lastVidReleased: string | null;
  noNotif: boolean;
};

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function baseState(base: LibraryItem | null): FullState {
  const s = (base?.state ?? {}) as Record<string, unknown>;
  return {
    lastWatched: typeof s.lastWatched === "string" ? s.lastWatched : new Date().toISOString(),
    timeWatched: num(s.timeWatched, 0),
    timeOffset: num(s.timeOffset, 0),
    overallTimeWatched: num(s.overallTimeWatched, 0),
    timesWatched: num(s.timesWatched, 0),
    flaggedWatched: num(s.flaggedWatched, 0),
    duration: num(s.duration, 0),
    video_id: typeof s.video_id === "string" ? s.video_id : null,
    watched: typeof s.watched === "string" && s.watched.length > 0 ? s.watched : null,
    lastVidReleased: typeof s.lastVidReleased === "string" ? s.lastVidReleased : null,
    noNotif: s.noNotif === true,
  };
}

type Change = { state: Partial<FullState>; inHistory?: boolean };

/** Writes what was watched. Whether the title is saved is the user's own choice
 *  and stays as it is; a title the library does not have yet goes in as watched,
 *  not as saved. `change` gives null when there is nothing to write. */
async function putWithState(
  authKey: string,
  meta: Meta,
  canonicalId: string,
  change: (prev: FullState) => Change | null | Promise<Change | null>,
): Promise<boolean> {
  let base: LibraryItem | null;
  try {
    base = await libraryGetOne(authKey, canonicalId);
  } catch {
    return false;
  }
  const prev = baseState(base);
  const changed = await change(prev);
  if (!changed) return true;
  const now = new Date().toISOString();
  const state: FullState = { ...prev, ...changed.state, lastWatched: now };
  const removed = base ? base.removed === true : true;
  const name = (base?.name?.trim() || meta.name || "").trim();
  if (!name) return false;
  const baseRecord = base as unknown as Record<string, unknown> | null;
  const baseHints = (baseRecord?.behaviorHints ?? {}) as Record<string, unknown>;
  const posterShape = baseRecord?.posterShape;
  const item = {
    _id: canonicalId,
    type: base?.type ?? (meta.type === "series" ? "series" : "movie"),
    name,
    poster: meta.poster ?? base?.poster ?? null,
    posterShape:
      posterShape === "square" || posterShape === "landscape" || posterShape === "poster"
        ? posterShape
        : "poster",
    background: meta.background ?? base?.background,
    state,
    behaviorHints: {
      defaultVideoId: baseHints.defaultVideoId ?? null,
      featuredVideoId: baseHints.featuredVideoId ?? null,
      hasScheduledVideos: baseHints.hasScheduledVideos ?? false,
    },
    removed,
    temp: base && !(removed && changed.inHistory) ? base.temp === true : true,
    _ctime: base?._ctime ?? now,
    _mtime: now,
  };
  try {
    await libraryPut(authKey, item as unknown as LibraryItem);
    return true;
  } catch {
    return false;
  }
}

export function markMovieWatchedStremio(
  authKey: string,
  meta: Meta,
  canonicalId: string,
  watched: boolean,
): Promise<boolean> {
  return putWithState(authKey, meta, canonicalId, (prev) => ({
    state: {
      flaggedWatched: watched ? 1 : 0,
      timesWatched: watched ? Math.max(1, prev.timesWatched) : prev.timesWatched,
    },
    // A film taken out of the history and watched again is back in it.
    inHistory: watched,
  }));
}

/** `marks`: "season:episode" → watched or not, for the episodes marked here. They
 *  go on top of the marks the item has at that moment, so the ones made on other
 *  devices stay. */
export function setEpisodesWatchedStremio(
  authKey: string,
  meta: Meta,
  canonicalId: string,
  marks: Map<string, boolean>,
  videos: CinemetaVideo[],
): Promise<boolean> {
  return putWithState(authKey, meta, canonicalId, async (prev) => {
    const before = await decodeWatchedEpisodes(prev.watched, videos);
    const after = new Set(before);
    for (const [episode, watched] of marks) {
      if (watched) after.add(episode);
      else after.delete(episode);
    }
    if (after.size === before.size && [...after].every((k) => before.has(k))) return null;
    const watched = await encodeWatchedEpisodes(after, videos);
    return watched ? { state: { watched } } : null;
  });
}
