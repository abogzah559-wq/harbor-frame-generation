import { simklRequest } from "./client";
import { simklTargetIds } from "./ids";
import type { SimklIds, SimklItem, SimklTarget } from "./types";

export type RawIds = {
  simkl?: number;
  imdb?: string;
  tmdb?: number | string;
  tvdb?: number;
  mal?: number;
  anidb?: number;
};
type RawNode = { title?: string; year?: number | null; ids?: RawIds };
type RawEntry = {
  added_to_watchlist_at?: string;
  last_watched_at?: string | null;
  watched_episodes_count?: number;
  movie?: RawNode;
  show?: RawNode;
};
type RawAllItems = { movies?: RawEntry[]; shows?: RawEntry[]; anime?: RawEntry[] };

export function num(v: number | string | undefined): number | undefined {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

export function mapIds(ids: RawIds | undefined): SimklIds {
  return {
    simkl: ids?.simkl,
    imdb: ids?.imdb,
    tmdb: num(ids?.tmdb),
    tvdb: ids?.tvdb,
    mal: ids?.mal,
    anidb: ids?.anidb,
  };
}

async function requestStatus(status: string): Promise<RawAllItems> {
  // Simkl answers with null when there is nothing on the list.
  return (await simklRequest<RawAllItems | null>(`/sync/all-items/all/${status}`)) ?? {};
}

async function fetchByStatus(status: string, onError?: () => void): Promise<SimklItem[]> {
  const data = await requestStatus(status).catch((): RawAllItems => {
    onError?.();
    return {};
  });
  const out: SimklItem[] = [];
  for (const e of data.movies ?? []) {
    const m = e.movie;
    if (!m) continue;
    out.push({
      type: "movie",
      title: m.title ?? "",
      year: m.year ?? null,
      ids: mapIds(m.ids),
      watchedAt: e.added_to_watchlist_at,
    });
  }
  for (const e of [...(data.shows ?? []), ...(data.anime ?? [])]) {
    const s = e.show;
    if (!s) continue;
    out.push({
      type: "show",
      title: s.title ?? "",
      year: s.year ?? null,
      ids: mapIds(s.ids),
      watchedAt: e.added_to_watchlist_at,
    });
  }
  return out;
}

/** `onError`: the list could not be had (it is not empty). */
export async function fetchWatchlist(onError?: () => void): Promise<SimklItem[]> {
  return fetchByStatus("plantowatch", onError);
}

export async function fetchWatchingItems(onError?: () => void): Promise<SimklItem[]> {
  return fetchByStatus("watching", onError);
}

export async function addToWatchlist(target: SimklTarget): Promise<boolean> {
  try {
    if (target.kind === "movie") {
      await simklRequest("/sync/add-to-list", {
        method: "POST",
        body: { movies: [{ to: "plantowatch", ids: target.ids }] },
      });
      return true;
    }
    const ids = simklTargetIds(target);
    await simklRequest("/sync/add-to-list", {
      method: "POST",
      body: { shows: [{ to: "plantowatch", ids }] },
    });
    return true;
  } catch {
    return false;
  }
}

function namesOf(kind: "movie" | "show", ids: RawIds | undefined): string[] {
  const { imdb, tmdb, mal } = mapIds(ids);
  return [imdb, tmdb && `tmdb:${kind === "movie" ? "movie" : "tv"}:${tmdb}`, mal && `mal:${mal}`].filter((v): v is string => !!v);
}

/** Off "plan to watch", by the ids Harbor has for the titles. Simkl has one call
 *  to take a title off a list, and it deletes what was watched of it as well. So
 *  that one is only for titles without a history. The others move to the list
 *  where a title that was watched belongs, and those on another list stay there. */
export async function removeFromWatchlist(harborIds: string[]): Promise<boolean> {
  const wanted = new Set(harborIds);
  const remove = { movies: [] as object[], shows: [] as object[] };
  const move = { movies: [] as object[], shows: [] as object[] };
  try {
    const planned = await requestStatus("plantowatch");
    const sort = (entries: RawEntry[] | undefined, kind: "movie" | "show") => {
      for (const e of entries ?? []) {
        const ids = (kind === "movie" ? e.movie : e.show)?.ids;
        if (!ids || !namesOf(kind, ids).some((id) => wanted.has(id))) continue;
        const bucket = kind === "movie" ? "movies" : "shows";
        const { last_watched_at: at } = e;
        if (!at && !e.watched_episodes_count) remove[bucket].push({ ids });
        else if (kind === "movie") move.movies.push({ to: "completed", ids, ...(at ? { watched_at: at } : {}) });
        else move.shows.push({ to: "watching", ids });
      }
    };
    sort(planned.movies, "movie");
    sort([...(planned.shows ?? []), ...(planned.anime ?? [])], "show");
    if (remove.movies.length + remove.shows.length > 0) {
      await simklRequest("/sync/history/remove", { method: "POST", body: remove });
    }
    if (move.movies.length + move.shows.length > 0) {
      await simklRequest("/sync/add-to-list", { method: "POST", body: move });
    }
    return true;
  } catch {
    return false;
  }
}
