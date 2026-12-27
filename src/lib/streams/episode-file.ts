import { isVideoName, parseEpisodeName, sayEpisodeName, type EpisodeName } from "./episode-name";
import { bareTitle, partsOf, saidEpisodes, tells, type EpisodeTitle } from "./episode-titles";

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
  /** The file that the others in the room watch, whatever its name says here. */
  shared?: boolean;
  /** The file of the same pack that played before, and how many episodes ago: a pack
   *  counts in one way from its first file to its last. */
  after?: { name: string; by: number; season?: number } | null;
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

/** The number is higher than any of its season: it can only be one of the whole show. */
const beyondSeason = (hint: EpisodeHint, n: number) =>
  hint.titles?.length ? n > Math.max(...hint.titles.map((t) => t.episode)) : hint.entryEpisode != null;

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
        // `S02E25` is the first episode of a season that goes on counting.
        const goesOn = absolute != null && beyondSeason(hint, absolute) ? single(name.episodes, absolute) : null;
        if (goesOn) return goesOn;
        // The second part of a season is sometimes counted from 1 again.
        return entryEpisode != null && name.episodes.includes(entryEpisode) ? "unknown" : other;
      }
      // `S01E1122`, `S14E1122`: a long show counted from its first episode.
      const wholeShow = absolute != null && (name.season === 1 || absolute >= 100);
      return (wholeShow && single(name.episodes, absolute)) || other;
    }
    if (season === 0 && !name.extra) return "unknown";
    for (const n of [absolute, entryEpisode]) {
      const said = n == null ? null : single(name.episodes, n);
      if (said) return said;
    }
    // Counted in the season or in the show: past the first season it may be either.
    const said = single(name.episodes, episode);
    return said && season > 1 ? "unknown" : (said ?? other);
  }

  if (name.absolute?.length) {
    // `Show - 01` is the first of the show and not its first special.
    if (season === 0 && !name.extra) return "unknown";
    // In the folder of its season a number counts from the start of the season.
    if (name.season === season) {
      const said = single(name.absolute, episode);
      if (said) return said;
      const goesOn = absolute != null && beyondSeason(hint, absolute) ? single(name.absolute, absolute) : null;
      if (goesOn) return goesOn;
      if (isGlued(name, season, episode)) return "same";
      return entryEpisode != null && name.absolute.includes(entryEpisode) ? "unknown" : other;
    }
    // `Season 1/Show - 57`: only the count of the whole show leads out of its folder.
    if (name.season != null) return (name.season === 1 && absolute != null && single(name.absolute, absolute)) || other;
    if (absolute != null) {
      const said = single(name.absolute, absolute);
      if (said) return said;
    }
    if (entryEpisode != null && name.absolute.includes(entryEpisode)) return single(name.absolute, entryEpisode)!;
    if (season <= 1) return single(name.absolute, episode) ?? (isGlued(name, season, episode) ? "same" : other);
    if (isGlued(name, season, episode)) return "same";
    return absolute != null && !name.absolute.includes(episode) ? other : "unknown";
  }

  if (isGlued(name, season, episode)) return "same";
  if (name.season == null || name.season === season || name.loose.length === 0) return "unknown";
  // `Season 3/07.mkv`
  const maybe = entryEpisode != null && entryEpisode !== episode && [episode, entryEpisode].some((n) => name.loose.includes(n));
  return maybe ? "unknown" : other;
}

const says = (name: EpisodeName, n: number | null | undefined) =>
  n != null && (name.episodes.includes(n) || !!name.absolute?.includes(n));

/** The number is right for a season that another site counts otherwise. */
const ofOtherSeason = (name: EpisodeName, { season, episode, entryEpisode }: EpisodeHint): boolean =>
  entryEpisode != null && name.season != null && name.season !== season && !name.extra && (says(name, episode) || says(name, entryEpisode));

/** An anime site has an entry of its own for what is a part of a season elsewhere, and a
 *  release may follow either: `S01E14` and `S02E01` can both be episode 14 of season 17.
 *  Where the entry is the season, `S01E05` is episode 5 of the first and no other. */
export const maybeOtherSeason = (name: EpisodeName, hint: EpisodeHint): boolean =>
  hint.entryEpisode !== hint.episode && ofOtherSeason(name, hint);

/** What could be a season and an episode in one number: the last one there is, `104` in
 *  "Room 104 - 07" is the name of the show. */
const gluedNumber = (name: EpisodeName): number | undefined => name.absolute?.[0] ?? name.loose[name.loose.length - 1];

/** `507` for season 5, episode 7. */
const isGlued = (name: EpisodeName, season: number, episode: number) =>
  name.episodes.length === 0 &&
  (name.season == null || name.season === season) &&
  season > 0 &&
  gluedNumber(name) === season * 100 + episode;

/** The name can be read as a season and an episode in one number. */
const maybeGlued = (name: EpisodeName) => {
  const n = gluedNumber(name) ?? 0;
  return n > 100 && n % 100 > 0 && n % 100 <= 60;
};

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
  const { season, episode, absolute } = hint;
  // `- 01` to `- 12` with no special among them are not the specials.
  if (season === 0 && !reads.some((r) => r.extra)) return null;
  // One file proves no order: its number has to be the one, in the folder of the season.
  if (reads.length < 2) return reads[0]?.season === season && reads[0].loose.length > 0 ? [reads[0].loose[0]] : null;
  /** The pack or the folder says that they are of this season. */
  const ofSeason = reads.every((r) => r.season === season);
  for (const column of columns(reads)) {
    // `501`, `502`: a season and an episode in every one.
    const seasons = new Set(column.map((n) => Math.floor(n / 100)));
    if (seasons.size === 1 && seasons.has(season) && column.every((n) => n % 100 > 0)) {
      return column.map((n) => n % 100);
    }
    if (!follow(column)) continue;
    const first = Math.min(...column);
    if (first <= 1 && (ofSeason || season <= 1)) return column;
    // A season that goes on counting from the one before it, or all of the show.
    if (absolute != null && episode != null && column.includes(absolute)) {
      const either = !ofSeason && first <= 1 && column.includes(episode) && absolute !== episode;
      // The count of the show or that of a long season: only what no season has decides.
      if (either && !(hint.titles?.length && beyondSeason(hint, Math.max(...column)))) return null;
      return column.map((n) => n - absolute + episode);
    }
    // From 1, and nothing says that it is this season and not the one before it.
    if (first <= 1) return null;
    if (season <= 1 || (episode != null && column.includes(episode))) return column;
    if (ofSeason) return column.map((n) => n - first + 1);
  }
  return null;
}

/** The file whose name differs from that of the one before only in its number. */
function oneFurther(reads: EpisodeName[], { name, by }: { name: string; by: number }, pack?: string | null): number[] {
  const before = parseEpisodeName(name, pack);
  const alike = (r: EpisodeName) => r.season === before.season && r.junk === before.junk;
  const last = (list: number[] | undefined) => (list?.length ? list[by > 0 ? list.length - 1 : 0] + by : null);
  const next = last(before.episodes);
  if (next != null) return reads.flatMap((r, i) => (alike(r) && r.episodes.includes(next) ? [i] : []));
  const counted = last(before.absolute);
  const kind = (r: EpisodeName) => r.special ?? (before.special || r.extra === before.extra ? "" : "other");
  const main = reads.flatMap((r, i) => (alike(r) && kind(r) === (before.special ?? "") ? [i] : []));
  if (counted != null) return main.filter((i) => reads[i].absolute?.includes(counted));
  return main.filter((i) => {
    const { loose, episodes } = reads[i];
    if (episodes.length > 0 || loose.length === 0 || loose.length !== before.loose.length) return false;
    const changed = loose.flatMap((n, k) => (n === before.loose[k] ? [] : [n - before.loose[k]]));
    return changed.length === 1 && changed[0] === by;
  });
}

/** The folders that all the files are in. */
function sharedFolders(files: PackFile[]): number {
  const all = files.map((f) => f.name.split(/[\\/]+/).filter(Boolean).slice(0, -1));
  let n = 0;
  while (all.length > 0 && all.every((dirs) => dirs[n] != null && dirs[n] === all[0][n])) n++;
  return n;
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

/** Reads the names of a pack together: what stands in most of them is the name of the show,
 *  and makes no special of one ("Law & Order: Special Victims Unit"). */
function readPack(files: PackFile[], pack?: string | null): EpisodeName[] {
  const shared = sharedFolders(files);
  const reads = files.map((f) => parseEpisodeName(f.name, pack, shared));
  const most = (word: string) => !/^o[av][ad]s?$/.test(word) && reads.filter((r) => r.special === word).length > reads.length / 2;
  return reads.map((r) => (r.special && !r.junk && r.season !== 0 && most(r.special) ? { ...r, extra: false } : r));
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
  const list = readPack(pool.map((i) => files[i]), pack);
  const reads = new Map(pool.map((i, k) => [i, list[k]]));
  const read = (i: number) => reads.get(i)!;

  const named = findNamedFile(files, hint.filename, hint.filesize);
  const given = named >= 0 ? named : fileIdx != null && fileIdx >= 0 && fileIdx < files.length ? fileIdx : -1;
  const meant = reads.has(given) ? given : -1;
  const further = hint.after && (hint.after.season ?? season) === season ? oneFurther(list, hint.after, pack).map((k) => pool[k]) : [];
  const next = further.length === 1 ? further[0] : -1;

  /** What the season asked for is made of: the specials are season 0. */
  const ofKind = (i: number) => (season === 0 ? read(i).season === 0 || (read(i).extra && !read(i).junk) : !read(i).extra);
  const someMain = pool.some(ofKind);
  const isMain = (i: number) => !someMain || ofKind(i);

  const best = (list: number[]) =>
    list
      .slice()
      .sort(
        (a, b) =>
          Number(ofKind(b)) - Number(ofKind(a)) ||
          Number(b === meant) - Number(a === meant) ||
          Number(b === next) - Number(a === next) ||
          (files[b].size ?? 0) - (files[a].size ?? 0),
      )[0];

  // `Show - 05` beside `Show S2 - 05`, or in the pack that the season before was played
  // from, is of the first season: only a number of the whole show leads further.
  const noSeason = (i: number) => read(i).season == null;
  const marked = pool.some((i) => isMain(i) && (read(i).season ?? 0) > 1);
  const earlier = hint.after?.season != null && hint.after.season < season && parseEpisodeName(hint.after.name, pack).season == null;
  const plain = { ...hint, entryEpisode: null };

  const { absolute } = hint;
  const before = absolute != null && absolute > episode ? absolute - episode : 0;
  const numbersOf = (i: number) => [...read(i).episodes, ...(read(i).absolute ?? [])];
  const ofSeason = pool.filter((i) => isMain(i) && read(i).season === season && numbersOf(i).length > 0);
  const [least, most] = [Math.min(...ofSeason.flatMap(numbersOf)), Math.max(...ofSeason.flatMap(numbersOf))];
  // `S02E13` to `S02E36` go on from the season before; where there is an `S02E01` as well,
  // 13 is the thirteenth.
  const goesOn =
    before > 0 && ofSeason.length > 0 && least > before && beyondSeason(hint, most) && (!!hint.titles?.length || least === before + 1);

  const verdicts = new Map(
    pool.map((i): [number, Verdict] => {
      if (ofSeason.includes(i)) {
        if (goesOn) return [i, single(numbersOf(i), absolute!) ?? "other"];
        return [i, judgeEpisodeName(read(i), least <= 1 ? { ...hint, absolute: null } : hint)];
      }
      return [i, judgeEpisodeName(read(i), season > 1 && noSeason(i) && (marked || earlier) ? plain : hint)];
    }),
  );
  const heldIn = (i: number) => (verdicts.get(i) === "within" ? episodesHeld(read(i), hint) : [episode]);

  // Bare numbers, that only the files together explain.
  const main = pool.filter(isMain);
  const here = main.filter((i) => read(i).season === season);
  const bare = (here.length > 0 ? here : main.every(noSeason) ? main : []).filter((i) => read(i).episodes.length === 0);
  const numbers = bareNumbers(bare.map(read), hint);
  const at = numbers?.indexOf(episode) ?? -1;
  const byOrder: EpisodePick | null = at < 0 ? null : { index: bare[at], episodes: [episode], how: "order" };
  // In the folder of their season they need nobody to explain them, and say no as well as yes.
  const sure = here.length > 0 && numbers != null;
  const taken = (i: number) => sure && bare.includes(i) && i !== byOrder?.index;

  // An entry of an anime, that no two sites number alike: what is known of this very pack
  // comes before what its names could mean.
  const entry = hint.entryEpisode;
  const right = pool.some((i) => isMain(i) && ["same", "within"].includes(verdicts.get(i)!));
  if (entry != null) {
    const fits = (i: number) =>
      i >= 0 && !read(i).junk && !taken(i) && (verdicts.get(i) !== "other" || (!right && here.length === 0 && ofOtherSeason(read(i), hint)));
    if (fits(meant)) return { index: meant, episodes: heldIn(meant), how: verdicts.get(meant) === "same" ? "name" : "addon" };
    if (fits(next)) return { index: next, episodes: heldIn(next), how: verdicts.get(next) === "same" ? "name" : "order" };
  }

  // `507` is season 5, episode 7 only where every number of the pack can be read that way.
  const bareMain = pool.filter((i) => isMain(i) && read(i).episodes.length === 0);
  const glued = bareMain.every((i) => maybeGlued(read(i)));
  const counted = pool.filter((i) => verdicts.get(i) === "same" && !isGlued(read(i), season, episode));
  let byName = counted.length > 0 ? counted : glued ? pool.filter((i) => verdicts.get(i) === "same") : [];
  // `Featurettes/Inside Episode 3` is about it.
  byName = byName.filter((i) => isMain(i) || read(i).ownSeason || i === meant);
  // Files that say the season come first.
  const placed = byName.filter((i) => ofSeason.includes(i));
  if (placed.length > 0) {
    const own = placed.filter((i) => says(read(i), episode));
    byName = own.length > 0 && !goesOn ? own : placed;
  } else if (entry != null && absolute != null && entry !== absolute && byName.every(noSeason)) {
    // `- 30` and `- 05`, the fifth of its entry: a pack that has both counts the show, unless
    // it ends with the season.
    const whole = byName.filter((i) => isMain(i) && says(read(i), absolute));
    const last = Math.max(...main.flatMap(numbersOf));
    if (whole.length > 0 && whole.length < byName.length) {
      byName = last === hint.titles?.length ? byName.filter((i) => !whole.includes(i)) : whole;
    }
  }
  // `Episode 1` once for every season, with no season in sight.
  if (byName.filter(isMain).length > 1 && byName.every((i) => read(i).season == null && read(i).episodes.length > 0)) {
    byName = byName.includes(meant) ? [meant] : [];
  }
  const length = (i: number) => read(i).episodes.length || (read(i).absolute?.length ?? 0);
  const ranges = pool.filter((i) => verdicts.get(i) === "within");
  const byRange = ranges.filter((i) => length(i) === Math.min(...ranges.map(length)));

  // A name that every file carries is that of the show: the first episode has it too.
  const titles = hint.titles?.filter((t) => {
    const title = bareTitle(t.title);
    if (!tells(title) || main.length < 4) return true;
    return main.filter((i) => ` ${bareTitle(read(i).rest)} `.includes(` ${title} `)).length < main.length / 2;
  });
  const titled = (i: number) => {
    const r = read(i);
    return r.season == null || r.season === season ? saidEpisodes(r.rest, titles) : [];
  };
  const byTitle = titles ? pool.filter((i) => isMain(i) && titled(i).includes(episode)) : [];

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

  // The other way round for one entry of an anime: only its season is another one.
  if (entry != null && (entry !== episode || hint.unsure)) {
    const others = main.filter((i) => ofOtherSeason(read(i), hint) && says(read(i), entry));
    const seasons = new Set(main.map((i) => read(i).season));
    if (others.length === 1 && seasons.size === 1 && (hint.unsure || read(others[0]).season === season + 1)) {
      return { index: others[0], episodes: [episode], how: "order" };
    }
  }

  if (sure && byOrder) return byOrder;
  const open = (i: number) => i >= 0 && verdicts.get(i) === "unknown" && isMain(i) && !taken(i);
  if (open(meant)) return { index: meant, episodes: [episode], how: "addon" };
  if (open(next)) return { index: next, episodes: [episode], how: "order" };
  if (byOrder) return byOrder;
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

const MOST_IN_ONE = 4;

/**
 * The episodes a file with a range in its name holds, in the numbers of the show.
 * `S05E01E02 - Weight Loss` is one long episode in a list where the second episode
 * has another name.
 */
export function episodesHeld(name: EpisodeName, hint: EpisodeHint): number[] {
  if (!isEpisodeHint(hint)) return [];
  const list = name.episodes.length > 1 ? name.episodes : (name.absolute ?? []);
  // Ten of them in one name are ten files, or a video that nobody ends in one go.
  if (list.length < 2 || list.length > MOST_IN_ONE) return [hint.episode];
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
  const pool = videos.length > 0 ? videos : files.map((_, i) => i);
  const largest = pool.reduce((a, b) => ((files[b].size ?? 0) > (files[a].size ?? 0) ? b : a));
  if (fileIdx != null && files[fileIdx]) {
    // A disc image is no video by its name, and the film all the same: the sample beside it is not.
    const disc = /\.(?:iso|img)$/i.test(files[fileIdx].name) && (files[fileIdx].size ?? 0) > (files[largest].size ?? 0);
    if (pool.includes(fileIdx) || disc) return fileIdx;
  }
  return largest;
}

/** The episode of every file of a pack that is for this season; null where it is not known.
 *  `one`: any episode of it, with its number in the whole show. */
export function packEpisodes(
  files: PackFile[],
  season: number,
  pack?: string | null,
  one?: Pick<EpisodeHint, "episode" | "absolute" | "titles">,
): (number | null)[] {
  const reads = readPack(files, pack);
  const main = reads.filter((r) => !r.extra);
  const bare = main.filter((r) => r.episodes.length === 0 && (r.season == null || r.season === season));
  const numbers = bareNumbers(bare, { ...one, season, episode: one?.episode ?? null });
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
    const theirs = hint.shared && inOrder && fileIdx != null && files[fileIdx] && isVideoName(files[fileIdx].name);
    const pick: EpisodePick | null = theirs
      ? { index: fileIdx, episodes: episodesHeld(parseEpisodeName(files[fileIdx].name, pack), hint), how: "addon" }
      : pickEpisodeFile(files, hint, { fileIdx: inOrder ? fileIdx : null, pack });
    if (!pick) return null;
    const { index, episodes, how } = pick;
    const videos = files.filter((f) => isVideoName(f.name)).length;
    return { index, episodes, chosen: { how, name: files[index].name, size: files[index].size, videos } };
  }
  const index = pickFilmFile(files, { fileIdx, filename: hint?.filename, filesize: hint?.filesize });
  return index < 0 ? null : { index };
}
