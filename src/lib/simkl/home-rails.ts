import type { Meta } from "@/lib/cinemeta";
import type { HomeRow } from "@/views/home/home-types";
import type { Settings } from "@/lib/settings";
import { fetchWatchingItems, fetchWatchlist } from "./watchlist";
import type { SimklItem } from "./types";
import { getLocalCache } from "./activities";
import { enhanceGroupsWithRelations, type AnimeFranchise } from "./anime-grouping";
import { clearCdnCache, fetchSimklTrending } from "./home-rails/cdn";
import {
  groupSimklItemsByFranchise,
  hydrateSimklItems,
  hydrateSimklItemsFranchise,
} from "./home-rails/hydrate";
import { computeUpNextShows } from "./home-rails/up-next";

export { hydrateSimklItems };

const PER_RAIL = 24;

/** `onLost`: the key of a row that is missing because its list, or the titles on
 *  it, could not be had, and not because there is nothing on it. */
export async function buildSimklHomeRows(settings: Settings, onLost?: (key: string) => void): Promise<HomeRow[]> {
  if (!settings.simklHomeRailsEnabled) {
    void fetchWatchlist().catch(() => []);
    void fetchWatchingItems().catch(() => []);
    return [];
  }

  const tmdbKey = settings.tmdbKey;
  const cache = getLocalCache();
  const lost = { plan: false, watching: false, upcoming: !cache };
  const upcomingShows = cache ? await computeUpNextShows(cache, () => (lost.upcoming = true)) : [];

  const [plan, watching, trendingItems] = await Promise.all([
    fetchWatchlist(() => (lost.plan = true)).catch(() => ((lost.plan = true), [])),
    fetchWatchingItems(() => (lost.watching = true)).catch(() => ((lost.watching = true), [])),
    fetchSimklTrending().catch(() => []),
  ]);

  const isAnimeType = (it: SimklItem) =>
    it.ids.mal != null || it.ids.anidb != null || it.ids.kitsu != null;
  const watchingShows = watching.filter((it) => it.type === "show" && !isAnimeType(it));
  const watchingAnimeRaw = watching.filter(
    (it) => (it.type === "show" || it.type === "movie") && isAnimeType(it),
  );
  const planMovies = plan.filter((it) => it.type === "movie" && !isAnimeType(it));
  const planShows = plan.filter((it) => it.type === "show" && !isAnimeType(it));
  const planAnimeRaw = plan.filter(
    (it) => (it.type === "show" || it.type === "movie") && isAnimeType(it),
  );

  let watchingAnime = groupSimklItemsByFranchise(watchingAnimeRaw);
  let planAnime = groupSimklItemsByFranchise(planAnimeRaw);

  watchingAnime = await enhanceGroupsWithRelations(watchingAnime).catch(() => watchingAnime);
  planAnime = await enhanceGroupsWithRelations(planAnime).catch(() => planAnime);

  const [
    watchingShowsMetas,
    watchingAnimeMetas,
    planMoviesMetas,
    planShowsMetas,
    planAnimeMetas,
    upcomingMetas,
    trendingMetas,
  ] = await Promise.all([
    hydrateSimklItems(watchingShows.slice(0, PER_RAIL), tmdbKey),
    hydrateSimklItemsFranchise(watchingAnime.slice(0, PER_RAIL)),
    hydrateSimklItems(planMovies.slice(0, PER_RAIL), tmdbKey),
    hydrateSimklItems(planShows.slice(0, PER_RAIL), tmdbKey),
    hydrateSimklItemsFranchise(planAnime.slice(0, PER_RAIL)),
    hydrateSimklItems(upcomingShows.slice(0, PER_RAIL), tmdbKey),
    hydrateSimklItems(trendingItems.slice(0, PER_RAIL), tmdbKey),
  ]);

  const missing = (key: string, metas: Meta[], min: number, failed: boolean, listed: number) => {
    if (metas.length < min && (failed || listed >= min)) onLost?.(key);
  };
  missing("simkl-watching-shows", watchingShowsMetas, 1, lost.watching, watchingShows.length);
  missing("simkl-watching-anime", watchingAnimeMetas, 1, lost.watching, watchingAnime.length);
  missing("simkl-plantowatch-movies", planMoviesMetas, 4, lost.plan, planMovies.length);
  missing("simkl-plantowatch-shows", planShowsMetas, 4, lost.plan, planShows.length);
  missing("simkl-plantowatch-anime", planAnimeMetas, 4, lost.plan, planAnime.length);
  missing("simkl-upcoming", upcomingMetas, 1, lost.upcoming, upcomingShows.length);
  missing("simkl-trending", trendingMetas, 4, trendingItems.length === 0, trendingItems.length);

  const rows: HomeRow[] = [];

  const pager = (items: SimklItem[]) => async (page: number) => {
    const slice = items.slice((page - 1) * PER_RAIL, page * PER_RAIL);
    if (slice.length === 0) return [];
    return hydrateSimklItems(slice, tmdbKey);
  };

  const pagerFranchise = (items: AnimeFranchise[]) => async (page: number) => {
    const slice = items.slice((page - 1) * PER_RAIL, page * PER_RAIL);
    if (slice.length === 0) return [];
    return hydrateSimklItemsFranchise(slice);
  };

  if (watchingShowsMetas.length >= 1 && settings.simklGranularFilters.shows.watching) {
    rows.push({
      key: "simkl-watching-shows",
      type: "series",
      name: "Watching TV Shows on Simkl",
      metas: watchingShowsMetas,
      page: 1,
      hasMore: watchingShows.length > PER_RAIL,
      noDedup: true,
      fetcher: pager(watchingShows),
    });
  }

  if (watchingAnimeMetas.length >= 1 && settings.simklGranularFilters.anime.watching) {
    rows.push({
      key: "simkl-watching-anime",
      type: "series",
      name: "Watching Anime on Simkl",
      metas: watchingAnimeMetas,
      page: 1,
      hasMore: watchingAnime.length > PER_RAIL,
      noDedup: true,
      fetcher: pagerFranchise(watchingAnime),
    });
  }

  if (planMoviesMetas.length >= 4 && settings.simklGranularFilters.movies.plantowatch) {
    rows.push({
      key: "simkl-plantowatch-movies",
      type: "movie",
      name: "Plan to Watch Movies on Simkl",
      metas: planMoviesMetas,
      page: 1,
      hasMore: planMovies.length > PER_RAIL,
      noDedup: true,
      fetcher: pager(planMovies),
    });
  }

  if (planShowsMetas.length >= 4 && settings.simklGranularFilters.shows.plantowatch) {
    rows.push({
      key: "simkl-plantowatch-shows",
      type: "series",
      name: "Plan to Watch TV Shows on Simkl",
      metas: planShowsMetas,
      page: 1,
      hasMore: planShows.length > PER_RAIL,
      noDedup: true,
      fetcher: pager(planShows),
    });
  }

  if (planAnimeMetas.length >= 4 && settings.simklGranularFilters.anime.plantowatch) {
    rows.push({
      key: "simkl-plantowatch-anime",
      type: "series",
      name: "Plan to Watch Anime on Simkl",
      metas: planAnimeMetas,
      page: 1,
      hasMore: planAnime.length > PER_RAIL,
      noDedup: true,
      fetcher: pagerFranchise(planAnime),
    });
  }

  if (upcomingMetas.length >= 1 && settings.simklUpNextRailEnabled) {
    rows.push({
      key: "simkl-upcoming",
      type: "series",
      name: "Up Next on Simkl",
      metas: upcomingMetas,
      page: 1,
      hasMore: upcomingShows.length > PER_RAIL,
      noDedup: true,
      fetcher: pager(upcomingShows),
    });
  }

  if (trendingMetas.length >= 4 && settings.simklTrendingRailEnabled) {
    rows.push({
      key: "simkl-trending",
      type: trendingItems[0]?.type === "show" ? "series" : "movie",
      name: "Simkl Trending Today",
      metas: trendingMetas,
      page: 1,
      hasMore: trendingItems.length > PER_RAIL,
      noDedup: true,
      fetcher: pager(trendingItems),
    });
  }

  return rows;
}

export function clearHomeRailsCache() {
  clearCdnCache();
}
