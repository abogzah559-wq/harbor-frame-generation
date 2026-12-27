import { isVideoName, parseEpisodeName, sayEpisodeName, type EpisodeName } from "./episode-name";
import { partsOf, saidEpisodes, type EpisodeTitle } from "./episode-titles";

export { parseEpisodeName, sayEpisodeName, isVideoName, type EpisodeName };

/** The episode that is asked for, and what is known of it beside its number. */
export type EpisodeHint = {
  season: number | null;
  episode: number | null;
  /** An anime season is often an entry of its own that counts from 1 again. */
  entryEpisode?: number | null;
  /** Counted from the first episode of the show. */
  absolute?: number | null;
  /** The numbers above may be those of the entry only: a name with others is not wrong for that. */
  unsure?: boolean;
  /** The names of the episodes of the season. Packs do not all count the same: one that
   *  splits a long episode in two is a number ahead of the list from there on. */
  titles?: EpisodeTitle[];
  /** Which half of it is asked for, where the app shows two and the numbers above are of one. */
  part?: number;
  /** Picked by the viewer: a name that says another episode does not turn it down. */
  byHand?: boolean;
  /** The file the addon means. */
  filename?: string | null;
  filesize?: number | null;
  /** From the numbers above to the one the app shows: two where it counts one episode as two. */
  own?: (episode: number) => number[];
};

export type PackFile = { name: string; size?: number | null };

export type EpisodePick = {
  /** In the list that was given. */
  index: number;
  /** The episodes the file holds, as the show counts them; none for half of one. */
  episodes: number[];
  how: "name" | "range" | "title" | "order" | "only" | "addon";
};

export type Verdict = "same" | "within" | "other" | "unknown";

export const isEpisodeHint = (hint: EpisodeHint | null | undefined): hint is EpisodeHint & { season: number; episode: number } =>
  hint?.season != null && hint.episode != null;

const single = (episodes: number[], wanted: number): Verdict | null =>
  !episodes.includes(wanted) ? null : episodes.length > 1 ? "within" : "same";

/** What a name alone says of the episode that is asked for. */
export function judgeEpisodeName(name: EpisodeName, hint: EpisodeHint): Verdict {
  const { season, episode, absolute, entryEpisode } = hint;
  if (season == null || episode == null) return "unknown";
  const other = hint.unsure ? "unknown" : "other";

  if (name.episodes.length > 0) {
    if (name.season != null) {
      if (name.season === season) {
        const said = single(name.episodes, episode);
        if (said) return said;
        // The second part of a season is sometimes counted from 1 again.
        return entryEpisode != null && name.episodes.includes(entryEpisode) ? "unknown" : other;
      }
      // `S01E1122`, `S14E1122`: a long show counted from its first episode.
      const wholeShow = absolute != null && (name.season === 1 || absolute >= 100);
      return (wholeShow && single(name.episodes, absolute)) || other;
    }
    for (const n of [absolute, entryEpisode]) {
      const said = n == null ? null : single(name.episodes, n);
      if (said) return said;
    }
    // Counted in the season or in the show: past the first season it may be either.
    const said = single(name.episodes, episode);
    return said && season > 1 && absolute != null ? "unknown" : (said ?? other);
  }

  if (name.absolute?.length) {
    // In the folder of its season a number counts from the start of the season.
    if (name.season === season) {
      const said = single(name.absolute, episode);
      if (said) return said;
    }
    if (name.season != null && name.season !== season && !(name.season === 1 && absolute != null)) return other;
    if (absolute != null) {
      const said = single(name.absolute, absolute);
      if (said) return said;
    }
    if (entryEpisode != null && name.absolute.includes(entryEpisode)) return single(name.absolute, entryEpisode)!;
    if (season <= 1) {
      const said = single(name.absolute, episode);
      return said ?? (isGlued(name, season, episode) ? "same" : other);
    }
    if (isGlued(name, season, episode)) return "same";
    return absolute != null && !name.absolute.includes(episode) ? other : "unknown";
  }

  return isGlued(name, season, episode) ? "same" : "unknown";
}

/** `507` for season 5, episode 7. */
const isGlued = (name: EpisodeName, season: number, episode: number) =>
  name.episodes.length === 0 &&
  (name.season == null || name.season === season) &&
  season > 0 &&
  name.loose.includes(season * 100 + episode);

/** The name can be read as a season and an episode in one number. */
const maybeGlued = (name: EpisodeName) => name.loose.some((n) => n > 100 && n % 100 > 0 && n % 100 <= 60);

/** One number for each file, from the same place in every name, when each has its own. */
function columns(reads: EpisodeName[]): number[][] {
  const lists = reads.map((r) => (r.absolute?.length === 1 ? [...r.absolute, ...r.loose] : r.loose));
  if (lists.some((l) => l.length === 0)) return [];
  const out: number[][] = [];
  const least = Math.min(...lists.map((l) => l.length));
  for (let i = 0; i < least; i++) out.push(lists.map((l) => l[i]));
  for (let i = 1; i <= least; i++) out.push(lists.map((l) => l[l.length - i]));
  return out.filter((c) => new Set(c).size === c.length);
}

const follow = (numbers: number[]) => {
  const sorted = numbers.slice().sort((a, b) => a - b);
  return sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
};

/**
 * The episode number of every file of a season whose names carry a bare number only,
 * or null when the files do not agree on what the number means.
 */
function bareNumbers(reads: EpisodeName[], hint: EpisodeHint & { season: number }): number[] | null {
  // One file proves no order: its number has to be the one, in the folder of the season.
  if (reads.length < 2) return reads[0]?.season === hint.season && reads[0].loose.length > 0 ? [reads[0].loose[0]] : null;
  for (const column of columns(reads)) {
    // `501`, `502`: a season and an episode in every one.
    const seasons = new Set(column.map((n) => Math.floor(n / 100)));
    if (seasons.size === 1 && seasons.has(hint.season) && column.every((n) => n % 100 > 0)) {
      return column.map((n) => n % 100);
    }
    if (!follow(column)) continue;
    const first = Math.min(...column);
    if (first <= 1) return column;
    // A season that goes on counting from the one before it, or a pack of a few episodes.
    if (hint.absolute != null && hint.episode != null && column.includes(hint.absolute)) {
      return column.map((n) => n - hint.absolute! + hint.episode!);
    }
    if (hint.season <= 1 || (hint.episode != null && column.includes(hint.episode))) return column;
    if (reads.every((r) => r.season === hint.season)) return column.map((n) => n - first + 1);
  }
  return null;
}

const baseName = (path: string) => (path.split(/[\\/]+/).pop() ?? path).trim().toLowerCase();

/** Where the file is that the addon means. */
export function findNamedFile(files: PackFile[], filename: string | null | undefined, size?: number | null): number {
  if (!filename) return -1;
  const wanted = baseName(filename);
  const same = files.flatMap((f, i) => (baseName(f.name) === wanted ? [i] : []));
  if (same.length < 2) return same[0] ?? -1;
  // "01.avi" in the folder of every season.
  const sized = size ? same.filter((i) => files[i].size === size) : [];
  if (sized.length === 1) return sized[0];
  const path = filename.toLowerCase().replace(/\\/g, "/");
  const placed = same.filter((i) => files[i].name.toLowerCase().replace(/\\/g, "/").endsWith(path));
  return placed.length === 1 ? placed[0] : -1;
}

/**
 * The file of an episode in a pack, or null: not known. The largest file is never the
 * answer, it is the double episode and would play for every episode that is not found.
 *
 * @param fileIdx the addon's index, only when `files` is in the order of the torrent
 */
export function pickEpisodeFile(
  files: PackFile[],
  hint: EpisodeHint,
  { fileIdx, pack }: { fileIdx?: number | null; pack?: string | null } = {},
): EpisodePick | null {
  if (!isEpisodeHint(hint) || files.length === 0) return null;
  const { season, episode } = hint;
  const videos = files.flatMap((f, i) => (isVideoName(f.name) ? [i] : []));
  const pool = videos.length > 0 ? videos : files.map((_, i) => i);
  const reads = new Map(pool.map((i) => [i, parseEpisodeName(files[i].name, pack)]));
  const read = (i: number) => reads.get(i)!;

  const named = findNamedFile(files, hint.filename, hint.filesize);
  const meant = named >= 0 ? named : fileIdx != null && fileIdx >= 0 && fileIdx < files.length ? fileIdx : -1;

  const best = (list: number[]) =>
    list
      .slice()
      .sort(
        (a, b) =>
          Number(read(a).extra) - Number(read(b).extra) ||
          Number(b === meant) - Number(a === meant) ||
          (files[b].size ?? 0) - (files[a].size ?? 0),
      )[0];

  const someMain = pool.some((i) => !read(i).extra);
  const isMain = (i: number) => !someMain || !read(i).extra;

  const verdicts = new Map(pool.map((i) => [i, judgeEpisodeName(read(i), hint)]));
  // `507` is season 5, episode 7 only where every number of the pack can be read that way.
  const bareMain = pool.filter((i) => isMain(i) && read(i).episodes.length === 0);
  const glued = bareMain.every((i) => maybeGlued(read(i)));
  const counted = pool.filter((i) => verdicts.get(i) === "same" && !isGlued(read(i), season, episode));
  let byName = counted.length > 0 ? counted : glued ? pool.filter((i) => verdicts.get(i) === "same") : [];
  // `Episode 1` once for every season, with no season in sight.
  if (byName.filter(isMain).length > 1 && byName.every((i) => read(i).season == null && read(i).episodes.length > 0)) {
    byName = byName.includes(meant) ? [meant] : [];
  }
  const byRange = pool.filter((i) => verdicts.get(i) === "within");

  const titled = (i: number) => {
    const r = read(i);
    return r.season == null || r.season === season ? saidEpisodes(r.rest, hint.titles) : [];
  };
  const byTitle = hint.titles ? pool.filter((i) => isMain(i) && titled(i).includes(episode)) : [];

  // One episode of the list in two files, and the app shows two.
  if (hint.part && byTitle.length > 1) {
    const halves = new Map<number, number[]>();
    for (const i of byTitle) {
      const at = partsOf(read(i).rest)[0] ?? (read(i).episodes.length === 1 ? read(i).episodes[0] : null);
      if (at != null) halves.set(at, [...(halves.get(at) ?? []), i]);
    }
    const half = [...halves].sort((a, b) => a[0] - b[0])[hint.part - 1];
    if (half && halves.size > 1) return { index: best(half[1]), episodes: [], how: "title" };
  }

  const numbered = byName.length > 0 ? best(byName) : byRange.length > 0 ? best(byRange) : -1;
  if (numbered >= 0) {
    const said = titled(numbered);
    if (said.length > 0 && !said.includes(episode)) {
      // The number is right and the name is another episode's: the pack counts otherwise.
      if (byTitle.length > 0) {
        const index = best(byTitle);
        return { index, episodes: heldBy(titled(index), episode), how: "title" };
      }
      if (byName.length > 0) return null;
    }
    if (byName.length > 0) {
      // `[401] Fun Run` is both halves where the list has two and the pack no other file for them.
      const alone = said.filter((e) => e === episode || !pool.some((i) => i !== numbered && isMain(i) && titled(i).includes(e)));
      return { index: numbered, episodes: alone.length > 1 ? heldBy(alone, episode) : [episode], how: "name" };
    }
    return { index: numbered, episodes: episodesHeld(read(numbered), hint), how: "range" };
  }
  if (byTitle.length > 0) {
    const index = best(byTitle);
    return { index, episodes: heldBy(titled(index), episode), how: "title" };
  }

  // Bare numbers, that only the files together explain.
  const main = pool.filter(isMain);
  const here = main.filter((i) => read(i).season === season);
  const bare = (here.length > 0 ? here : main.every((i) => read(i).season == null) ? main : []).filter(
    (i) => read(i).episodes.length === 0,
  );
  const numbers = bareNumbers(bare.map(read), hint);
  if (numbers) {
    const at = numbers.indexOf(episode);
    if (at >= 0) return { index: bare[at], episodes: [episode], how: "order" };
  }
  if (meant >= 0 && reads.has(meant)) {
    const verdict = verdicts.get(meant)!;
    if (verdict === "unknown" && isMain(meant)) return { index: meant, episodes: [episode], how: "addon" };
  }
  if (main.length === 1 && verdicts.get(main[0]) === "unknown") {
    return { index: main[0], episodes: [episode], how: "only" };
  }
  return null;
}

/** Several titles in one name: only the ones next to the episode are its other half. */
function heldBy(said: number[], episode: number): number[] {
  const out = [episode];
  while (said.includes(out[0] - 1)) out.unshift(out[0] - 1);
  while (said.includes(out[out.length - 1] + 1)) out.push(out[out.length - 1] + 1);
  return out;
}

/**
 * The episodes a file with a range in its name holds, in the numbers of the show.
 * `S05E01E02 - Weight Loss` is one long episode in a list where the second episode
 * has another name.
 */
export function episodesHeld(name: EpisodeName, hint: EpisodeHint): number[] {
  if (!isEpisodeHint(hint)) return [];
  const list = name.episodes.length > 1 ? name.episodes : (name.absolute ?? []);
  if (list.length < 2) return [hint.episode];
  // Numbers from the first episode of the show, or of the entry, to those of the season.
  const at = [hint.episode, hint.absolute, hint.entryEpisode].find((n) => n != null && list.includes(n));
  if (at == null) return [hint.episode];
  const held = list.map((n) => n - at + hint.episode).filter((n) => n > 0);
  const said = saidEpisodes(name.rest, hint.titles);
  if (said.length === 0) return held;
  const known = held.filter((e) => said.includes(e) || !hint.titles?.some((t) => t.episode === e));
  return known.includes(hint.episode) ? known : held;
}

/** A film: the file the addon means, else the largest. */
export function pickFilmFile(
  files: PackFile[],
  { fileIdx, filename, filesize }: { fileIdx?: number | null; filename?: string | null; filesize?: number | null } = {},
): number {
  if (files.length === 0) return -1;
  const named = findNamedFile(files, filename, filesize);
  if (named >= 0) return named;
  const videos = files.flatMap((f, i) => (isVideoName(f.name) ? [i] : []));
  if (fileIdx != null && files[fileIdx] && (videos.length === 0 || videos.includes(fileIdx))) return fileIdx;
  const pool = videos.length > 0 ? videos : files.map((_, i) => i);
  return pool.reduce((a, b) => ((files[b].size ?? 0) > (files[a].size ?? 0) ? b : a));
}

/** The episode of every file of a pack that is for this season; null where it is not known. */
export function packEpisodes(files: PackFile[], season: number, pack?: string | null): (number | null)[] {
  const reads = files.map((f) => parseEpisodeName(f.name, pack));
  const main = reads.filter((r) => !r.extra);
  const bare = main.filter((r) => r.episodes.length === 0 && (r.season == null || r.season === season));
  const numbers = bareNumbers(bare, { season, episode: null });
  return reads.map((r) => {
    if (r.season != null && r.season !== season) return null;
    if (r.episodes.length > 0) return r.episodes[0];
    const at = bare.indexOf(r);
    if (numbers && at >= 0) return numbers[at];
    return !r.extra && r.absolute?.length ? r.absolute[0] : null;
  });
}

/** A pack was opened and none of its files is known to be the episode. */
export const EPISODE_NOT_FOUND = "episode-not-found";

/** The file to play of a pack: of the episode when one is asked for, else of the film. */
export function pickPackFile(
  files: PackFile[],
  hint: EpisodeHint | undefined,
  { fileIdx, inOrder, pack }: { fileIdx?: number | null; inOrder: boolean; pack?: string | null },
): { index: number; episodes?: number[]; chosen?: { how: string; name: string; size?: number | null; videos: number } } | null {
  if (hint && isEpisodeHint(hint)) {
    const pick = pickEpisodeFile(files, hint, { fileIdx: inOrder ? fileIdx : null, pack });
    if (!pick) return null;
    const { index, episodes, how } = pick;
    const videos = files.filter((f) => isVideoName(f.name)).length;
    return { index, episodes, chosen: { how, name: files[index].name, size: files[index].size, videos } };
  }
  const index = pickFilmFile(files, { fileIdx, filename: hint?.filename, filesize: hint?.filesize });
  return index < 0 ? null : { index };
}
