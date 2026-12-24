import { manualWatchedState } from "@/lib/manual-watched";
import { lastPlayedEpisode, readResumeEntry } from "@/lib/resume";

export type EpisodeProgress = {
  ratio: number;
  watched: boolean;
  startedAt: number;
};

const WATCHED_THRESHOLD = 0.85;
const SEASON_DONE_RATIO = 0.9;

export function resumeDefaultSeason(
  seriesId: string,
  seasons: { seasonNumber: number; episodeCount: number }[],
  stremioWatched?: Set<string>,
  lastPlayedSeasonHint?: number | null,
): number {
  const real = seasons
    .filter((s) => s.seasonNumber >= 1)
    .sort((a, b) => a.seasonNumber - b.seasonNumber);
  const first = real[0]?.seasonNumber ?? seasons[0]?.seasonNumber ?? 1;
  if (real.length <= 1) return first;

  const watchedInSeason = (sn: number): number => {
    if (!stremioWatched || stremioWatched.size === 0) return 0;
    let n = 0;
    const prefix = `${sn}:`;
    for (const k of stremioWatched) if (k.startsWith(prefix)) n += 1;
    return n;
  };
  const seasonDone = (s: { seasonNumber: number; episodeCount: number }): boolean =>
    s.episodeCount > 0 && watchedInSeason(s.seasonNumber) / s.episodeCount >= SEASON_DONE_RATIO;

  const nextUnwatched = real.find((s) => !seasonDone(s))?.seasonNumber ?? null;

  const hint =
    lastPlayedSeasonHint != null && real.some((s) => s.seasonNumber === lastPlayedSeasonHint)
      ? lastPlayedSeasonHint
      : (lastPlayedEpisode(seriesId)?.season ?? null);

  if (hint != null && real.some((s) => s.seasonNumber === hint)) {
    const hintObj = real.find((s) => s.seasonNumber === hint)!;
    if (seasonDone(hintObj) && nextUnwatched != null && nextUnwatched > hint) return nextUnwatched;
    return hint;
  }

  return nextUnwatched ?? real[real.length - 1]?.seasonNumber ?? first;
}

type Spot = { id: string; season: number; episode: number };

/** Where an episode may have been remembered. The same one has another number at the
 *  site of the show when an anime entry counts from 1 in each season, and the plain
 *  number is that of the show only where the entry goes on counting. */
function spotsOf(own: Spot, showId: string | null, showSeason?: number, showEpisode?: number, alsoAs?: string): Spot[] {
  const { season, episode } = own;
  const spots = [own];
  if (alsoAs && alsoAs !== own.id) spots.push({ ...own, id: alsoAs });
  if (!showId) return spots;
  const inShow = { id: showId, season: showSeason ?? season, episode: showEpisode ?? episode };
  spots.push(inShow);
  if (inShow.season === season || episode > inShow.episode) spots.push({ ...own, id: showId });
  return spots;
}

export function getEpisodeProgress(
  resumeId: string,
  season: number,
  episode: number,
  runtimeMin: number | null,
  traktImdbId: string | null,
  traktWatched: Set<string>,
  stremioWatched?: Set<string>,
  anilistWatched?: Set<string>,
  simklWatched?: Set<string>,
  malWatched?: Set<string>,
  traktSeason?: number,
  traktEpisode?: number,
  alsoAs?: string,
): EpisodeProgress {
  const spots = spotsOf({ id: resumeId, season, episode }, traktImdbId, traktSeason, traktEpisode, alsoAs);
  let entry: { ms: number; t: number } | null = null;
  for (const spot of spots) {
    const e = readResumeEntry(spot.id, spot.season, spot.episode);
    if (e && (!entry || e.t > entry.t)) entry = e;
  }
  const startedAt = entry?.t ?? 0;

  const manual = manualWatchedState(resumeId, season, episode);
  if (manual === false) return { ratio: 0, watched: false, startedAt };

  const ms = entry?.ms ?? 0;
  const durationMs = runtimeMin && runtimeMin > 0 ? runtimeMin * 60 * 1000 : 0;
  const ratio = durationMs > 0 && ms > 0 ? Math.min(1, ms / durationMs) : 0;

  const traktKey = traktImdbId ? `imdb:${traktImdbId}:${traktSeason ?? season}:${traktEpisode ?? episode}` : null;
  const traktDone = traktKey ? traktWatched.has(traktKey) : false;
  const stremioDone = stremioWatched ? stremioWatched.has(`${season}:${episode}`) : false;
  const anilistDone = anilistWatched ? anilistWatched.has(`${season}:${episode}`) : false;
  const simklDone = simklWatched ? simklWatched.has(`${season}:${episode}`) : false;
  const malDone = malWatched ? malWatched.has(`${season}:${episode}`) : false;
  const manualDone = spots.some((s) => manualWatchedState(s.id, s.season, s.episode) === true);
  const done = manualDone || traktDone || stremioDone || anilistDone || simklDone || malDone;

  return {
    ratio: done ? 1 : ratio,
    watched: done || ratio >= WATCHED_THRESHOLD,
    startedAt,
  };
}
