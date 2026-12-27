import { lastPlayedEpisode, type PlayedEpisode } from "./episode-identity";
import type { EpisodeHint } from "./episode-file";
import type { ScoredStream } from "./types";

const hashOf = (s: { infoHash?: string | null; url?: string | null }): string | null =>
  (s.infoHash ?? /(?<![\da-f])[\da-f]{40}(?![\da-f])/i.exec(s.url ?? "")?.[0] ?? null)?.toLowerCase() ?? null;

/**
 * How near a source is to the one that played the episode before it: 0 the same pack,
 * 1 the same series of releases, 2 the same addon, group and picture, 3 none of these.
 * Another release may count its episodes another way, and look and sound different.
 */
export function releaseDistance(s: ScoredStream, before: PlayedEpisode | null): 0 | 1 | 2 | 3 {
  const ref = before?.ref;
  if (!ref) return 3;
  const hash = hashOf(ref) ?? before.hash;
  if (hash && hashOf(s) === hash) return 0;
  if (ref.bingeGroup && s.behaviorHints?.bingeGroup === ref.bingeGroup) return 1;
  if (
    ref.addonId &&
    s.addonId === ref.addonId &&
    ref.releaseGroup &&
    s.releaseGroupNormalized === ref.releaseGroup &&
    s.resolution === ref.resolution
  ) {
    return 2;
  }
  return 3;
}

/**
 * The pack that plays, as a source for the next episode: it can be asked before any
 * addon has answered, and which file is picked depends on the pack alone.
 */
export function packGoesOn(before: PlayedEpisode | null): ScoredStream | null {
  const from = before?.stream;
  if (!from?.infoHash || (before!.packFiles ?? 0) < 2) return null;
  const { filename: _f, fileName: _n, videoSize: _s, ...hints } = from.behaviorHints ?? {};
  return {
    ...from,
    url: undefined,
    fileIdx: undefined,
    size: null,
    season: null,
    episode: null,
    episodeTitle: null,
    title: undefined,
    description: undefined,
    behaviorHints: hints,
    goesOn: true,
  };
}

/** The file of this very pack that played, and how many episodes before this one. */
export function fileBefore(
  pack: ScoredStream,
  metaId: string,
  at: { season: number; episode: number },
  before: PlayedEpisode | null = lastPlayedEpisode(),
): EpisodeHint["after"] {
  const name = before?.ref?.fileName;
  if (!before || !name || before.metaId !== metaId) return null;
  if (hashOf(pack) == null || hashOf(pack) !== (hashOf(before.ref ?? {}) ?? before.hash)) return null;
  // From another season: how the pack counts is known, and not how far it is.
  if (before.season !== at.season) return { name, by: 0, season: before.season };
  // From the last of a double on, from the first of it back.
  const from = at.episode > before.episode ? Math.max(...before.covers) : Math.min(...before.covers);
  return at.episode === from ? null : { name, by: at.episode - from };
}

export { hashOf };
