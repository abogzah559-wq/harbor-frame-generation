import { fetchUpcomingEpisodes } from "./calendar";
import { hydrateTraktItems } from "./hydrate";
import {
  fetchMovieRecommendations,
  fetchShowRecommendations,
} from "./recommendations";
import type { TraktItem } from "./types";
import { fetchWatchlist } from "./watchlist";
import type { Meta } from "@/lib/cinemeta";
import type { HomeRow } from "@/views/home/home-types";

const PER_RAIL = 24;
const MIN_ROW = 4;

/** `onLost`: the key of a row that is missing because its list, or the titles on
 *  it, could not be had, and not because there is nothing on it. */
export async function buildTraktHomeRows(tmdbKey: string, onLost?: (key: string) => void): Promise<HomeRow[]> {
  const lost = new Set<string>();
  const ask = <T>(key: string, list: (onError: () => void) => Promise<T[]>): Promise<T[]> => {
    const onError = () => void lost.add(key);
    return list(onError).catch(() => {
      onError();
      return [];
    });
  };
  const [watchlist, movieRecs, showRecs, upcoming] = await Promise.all([
    ask("trakt-watchlist", fetchWatchlist),
    ask("trakt-recs-movies", fetchMovieRecommendations),
    ask("trakt-recs-shows", fetchShowRecommendations),
    ask("trakt-upcoming", (onError) => fetchUpcomingEpisodes(14, onError)),
  ]);

  const upcomingItems: TraktItem[] = dedupeItems(
    upcoming.map((ep) => ({
      type: "show" as const,
      title: ep.title,
      year: ep.year,
      ids: ep.ids,
    })),
  );

  const [watchlistMetas, upcomingMetas, recMovieMetas, recShowMetas] =
    await Promise.all([
      hydrateTraktItems(watchlist.slice(0, PER_RAIL), tmdbKey),
      hydrateTraktItems(upcomingItems.slice(0, PER_RAIL), tmdbKey),
      hydrateTraktItems(movieRecs.slice(0, PER_RAIL), tmdbKey),
      hydrateTraktItems(showRecs.slice(0, PER_RAIL), tmdbKey),
    ]);

  const missing = (key: string, metas: Meta[], listed: number) => {
    if (metas.length < MIN_ROW && (lost.has(key) || listed >= MIN_ROW)) onLost?.(key);
  };
  missing("trakt-watchlist", watchlistMetas, watchlist.length);
  missing("trakt-upcoming", upcomingMetas, upcomingItems.length);
  missing("trakt-recs-movies", recMovieMetas, movieRecs.length);
  missing("trakt-recs-shows", recShowMetas, showRecs.length);

  const rows: HomeRow[] = [];
  const pager = (items: TraktItem[]) => async (page: number) => {
    const slice = items.slice((page - 1) * PER_RAIL, page * PER_RAIL);
    if (slice.length === 0) return [];
    return hydrateTraktItems(slice, tmdbKey);
  };

  if (watchlistMetas.length >= MIN_ROW) {
    rows.push({
      key: "trakt-watchlist",
      type: watchlist[0]?.type === "show" ? "series" : "movie",
      name: "Your Trakt Watchlist",
      metas: watchlistMetas,
      page: 1,
      hasMore: false,
      noDedup: true,
      fetcher: pager(watchlist),
    });
  }

  if (upcomingMetas.length >= MIN_ROW) {
    rows.push({
      key: "trakt-upcoming",
      type: "series",
      name: "Up Next on Trakt",
      metas: upcomingMetas,
      page: 1,
      hasMore: false,
      noDedup: true,
      fetcher: pager(upcomingItems),
    });
  }

  if (recMovieMetas.length >= MIN_ROW) {
    rows.push({
      key: "trakt-recs-movies",
      type: "movie",
      name: "Trakt Recommends: Movies",
      metas: recMovieMetas,
      page: 1,
      hasMore: false,
      noDedup: true,
      fetcher: pager(movieRecs),
    });
  }

  if (recShowMetas.length >= MIN_ROW) {
    rows.push({
      key: "trakt-recs-shows",
      type: "series",
      name: "Trakt Recommends: Series",
      metas: recShowMetas,
      page: 1,
      hasMore: false,
      noDedup: true,
      fetcher: pager(showRecs),
    });
  }

  return rows;
}

function dedupeItems(items: TraktItem[]): TraktItem[] {
  const seen = new Set<string>();
  const out: TraktItem[] = [];
  for (const it of items) {
    const k = it.ids.imdb ?? (it.ids.tmdb != null ? `tmdb:${it.ids.tmdb}` : null);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  return out;
}
