import {
  episodesHeld,
  isEpisodeHint,
  isVideoName,
  judgeEpisodeName,
  maybeOtherSeason,
  parseEpisodeName,
  sayEpisodeName,
  type EpisodeHint,
  type EpisodeName,
  type Verdict,
} from "./episode-file";
import { saidEpisodes } from "./episode-titles";
import type { Stream } from "./types";

type Named = Pick<Stream, "title" | "name" | "description" | "behaviorHints" | "url" | "infoHash">;

const linesOf = (s: Named) =>
  [s.title, s.description, s.name]
    .filter((t): t is string => !!t)
    .flatMap((t) => t.split(/\r?\n/))
    .map((l) => l.replace(/^[^\p{L}\p{N}[(]+/u, "").trim())
    .filter(Boolean);

/** The name of the file a source plays, as its addon tells it. */
export function streamFileName(s: Named): string | null {
  return s.behaviorHints?.filename ?? s.behaviorHints?.fileName ?? linesOf(s).find(isVideoName) ?? null;
}

export type StreamEpisode = {
  verdict: Verdict;
  /** The episodes in it, where its name says so. */
  episodes?: number[];
  read: EpisodeName | null;
};

/** Which episode a source says it is: from the number in its name, and from the title there. */
export function judgeStream(s: Named, hint: EpisodeHint | null | undefined): StreamEpisode {
  if (!isEpisodeHint(hint)) return { verdict: "unknown", read: null };
  const file = streamFileName(s);
  const lines = linesOf(s);
  let read = file ? parseEpisodeName(file, lines.find((l) => l !== file && !isVideoName(l))) : null;
  if (!read) {
    // The name of a release, or any words of the addon: only a season with an episode counts.
    read = lines.map((l) => parseEpisodeName(l, null, 0, true)).find((r) => r.ownSeason && r.episodes.length > 0) ?? null;
    if (!read) return { verdict: "unknown", read: null };
  }
  const { episode, season } = hint;
  let verdict = judgeEpisodeName(read, hint);
  // An addon that was asked for an entry of an anime knows better than a count over its seasons.
  if (verdict === "other" && hint.entryEpisode != null && read.absolute?.length && read.episodes.length === 0) verdict = "unknown";
  if (verdict === "other" && maybeOtherSeason(read, hint)) verdict = "unknown";
  const said = read.season == null || read.season === season ? saidEpisodes(read.rest, hint.titles) : [];
  if (said.length > 0 && !said.includes(episode)) {
    // The number is of another list: a pack that is opened here has the right file as well.
    const wrong = verdict === "same" || verdict === "within" ? (s.infoHash && !s.url ? "unknown" : "other") : verdict;
    return { verdict: wrong, read };
  }
  if (said.includes(episode) && verdict !== "within") return { verdict: "same", episodes: said, read };
  // `S01E01-E10` is one file only where it is the name of one: else it is a pack, and this is a part of it.
  if (verdict === "within") return { verdict, episodes: file && isVideoName(file) ? episodesHeld(read, hint) : undefined, read };
  return { verdict, episodes: verdict === "same" ? [episode] : undefined, read };
}

const bareName = (name: string) => name.replace(/\\/g, "/").split("/").pop()!.replace(/\.[a-z\d]{2,4}$/i, "");

/**
 * One line of the log for every file that is opened for an episode, and for every one
 * that is turned down: what was asked for, what came, and why. No link and no key.
 */
export function logEpisode(
  hint: EpisodeHint | null | undefined,
  from: { addon?: string | null; infoHash?: string | null; fileIdx?: number | null; name?: string | null },
  decision: string,
): void {
  if (!isEpisodeHint(hint)) return;
  const name = from.name ? bareName(from.name) : "";
  const parts = [
    from.addon,
    from.infoHash ? from.infoHash.slice(0, 8).toLowerCase() : "link",
    from.fileIdx != null ? `file ${from.fileIdx}` : null,
    name ? `"${name.slice(0, 120)}"` : "no name",
    name ? `read ${sayEpisodeName(parseEpisodeName(from.name!))}` : null,
  ].filter(Boolean);
  console.warn(`[episode] S${hint.season}E${hint.episode} from ${parts.join(", ")}: ${decision}`);
}
