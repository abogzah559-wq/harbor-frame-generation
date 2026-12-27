import type { Chapter } from "@/lib/player/bridge";
import type { PlayEpisode } from "@/lib/view";

type Played = { episode?: PlayEpisode; covers?: number[] };

/** The other episode of a file with two in it, as far as it is known. */
export function otherEpisode(ep: PlayEpisode, n: number): PlayEpisode {
  const shift = n - ep.episode;
  if (shift === 0) return ep;
  const moved = (id: string | undefined) => id?.replace(/:(\d+)$/, (_, k: string) => `:${Number(k) + shift}`);
  return {
    season: ep.season,
    episode: n,
    imdbId: ep.imdbId,
    imdbSeason: ep.imdbSeason,
    imdbEpisode: ep.imdbEpisode != null ? ep.imdbEpisode + shift : undefined,
    kitsuStreamId: moved(ep.kitsuStreamId),
    videoId: moved(ep.videoId),
  };
}

const isDouble = (covers: number[] | undefined): covers is number[] => (covers?.length ?? 0) > 1;

/** All that is in the file: what is watched of it is watched of each. */
export const playedEpisodes = ({ episode, covers }: Played): PlayEpisode[] =>
  !episode ? [] : isDouble(covers) ? covers.map((n) => otherEpisode(episode, n)) : [episode];

/** Those that the position has come to, and the one that was opened. */
export function reachedEpisodes(asked: number, covers: number[] | undefined, positionSec: number, durationSec: number): number[] {
  if (!isDouble(covers) || durationSec <= 0) return [asked];
  return covers.filter((n, i) => n === asked || positionSec / durationSec >= (i / covers.length) * 0.95);
}

/** The one that plays at this position: what is gone on with later. */
export function episodeAt(played: Played, positionSec: number, durationSec: number): PlayEpisode | undefined {
  const { episode, covers } = played;
  if (!episode || !isDouble(covers)) return episode;
  const reached = reachedEpisodes(covers[0], covers, positionSec, durationSec);
  return otherEpisode(episode, Math.max(...reached));
}

/** How far from the middle a chapter may be and still be the start of the second half. */
const NEAR = 0.12;

/** Where an episode that is not the first in its file starts: only where the file says so. */
export function startInDouble(
  episode: number,
  covers: number[] | undefined,
  chapters: Chapter[],
  durationSec: number,
): number | null {
  const at = covers?.indexOf(episode) ?? -1;
  if (!isDouble(covers) || at <= 0 || durationSec <= 0) return null;
  const middle = (durationSec * at) / covers.length;
  let best: number | null = null;
  for (const { startSec } of chapters) {
    if (startSec > 0 && (best == null || Math.abs(startSec - middle) < Math.abs(best - middle))) best = startSec;
  }
  return best != null && Math.abs(best - middle) <= durationSec * NEAR ? best : null;
}
