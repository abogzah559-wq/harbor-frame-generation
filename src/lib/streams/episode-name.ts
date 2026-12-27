/**
 * What the name of a video file says about the episode in it.
 *
 * Release names mix the number of the episode with a year, a picture size, a codec
 * and a checksum, and a season is counted in more than one way. So nothing here
 * guesses: a number that could be something else is kept apart in `loose`, and only
 * the other files of the same pack can explain it (see episode-file.ts).
 */
export type EpisodeName = {
  /** From the name itself, else from the folder it is in. 0: specials. */
  season: number | null;
  /** The season was read from the name of the file, not from a folder. */
  ownSeason: boolean;
  /** Every episode in the file: `S05E01E02` holds two. Empty: not said. */
  episodes: number[];
  /** `Title - 26`: counted from the first episode of the show, or of the season. */
  absolute?: number[];
  /** Bare numbers, in the order they stand: `07.mkv`, `the.office.507.hdtv`. */
  loose: number[];
  /** A trailer, a special, an opening without credits and so on. */
  extra: boolean;
  /** Never an episode: a sample, a trailer, an opening without credits. */
  junk: boolean;
  /** The word in the name of the file that says so, where it is not one of those: it can be
   *  part of the show's name. */
  special?: string;
  /** What stands after the number: the title, when the name has one. */
  rest: string;
};

const EXTENSION = /\.(?:mkv|mp4|avi|mov|m4v|webm|ts|flv|wmv|m2ts|mpg|mpeg|ogv|3gp|divx|vob|iso|strm)$/i;
const VIDEO = /\.(?:mkv|mp4|avi|mov|m4v|webm|ts|flv|wmv|m2ts|mpg|mpeg|ogv|3gp|divx)(?:[?#]|$)/i;

export const isVideoName = (name: string): boolean => VIDEO.test(name.trim());

const JUNK =
  /(?<![a-z\d])(?:sample|trailers?|teasers?|bloopers?|gag reels?|nc ?(?:op|ed)\d*|creditless|clean (?:op|ed)|textless|menus?|promos?|previews?|pv ?\d*|cm ?\d+|commentary)(?![a-z\d])/i;
const SPECIAL =
  /(?<![a-z\d])(?:featurettes?|extras?|bonus|deleted scenes?|interviews?|behind the scenes|making of|webisodes?|oads?|ovas?|specials?|sp ?\d+)(?![a-z\d])/i;

/** A word for "season" or "episode" in the languages packs are named in. */
const SEASON_WORD = "s|season|series|saison|temporada|temp|stagione|staffel|sezon|сезон";
const EPISODE_WORD = "e|ep|eps|episode|episodes|episodio|épisode|cap|capitulo|capítulo|folge|odcinek|серия|серии";

const START = "(?<![a-z\\d])";
/** `S05E07`, `S05 - E07`, `Season 5, Episode 07`, `Temp.5 Cap.7` */
const SEASON_EPISODE = new RegExp(
  `${START}(?:${SEASON_WORD})[ :]{0,2}0*(\\d{1,4})(?:[ ,-]{0,3}|x)(?:${EPISODE_WORD})[ :]?0*(\\d{1,4})(?!\\d)`,
  "iu",
);
/** `5x07`; `1920x1080` and `5.1x264` are not one. */
const CROSS = /(?<![a-z\d])0*(\d{1,2})x(?!26[3-6](?!\d))0*(\d{2,3})(?![\dpi])/i;
/** `Friends 1x2` */
const CROSS_ONE = /(?<![a-z\d])0*(\d{1,2})x(\d)(?![\da-z])/i;
/** `BlackMirrorS01E02` */
const STUCK = /(?<=[a-z])s(\d{2})e(\d{2,3})(?!\d)/i;
/** `S2 - 05` */
const SEASON_DASH = new RegExp(
  `${START}(?:${SEASON_WORD})[ :]?0*(\\d{1,2}) - 0*(\\d{1,4})(?:v\\d)?(?=$|[ \\[(])`,
  "iu",
);
/** `[5.07]`, `[5.01.02]` */
const BRACKET_DOTS = /\[(?!1\.(?:78|85)\]|2\.(?:35|39|40)\])0*(\d{1,2})\.(\d{2})(?:\.(\d{1,2}))?\]/;
/** `Cap.507`: season 5, episode 7 */
const CAP = /(?<![a-z\d])cap(?:itulo|ítulo)?[ .]?(\d{1,2})(\d{2})(?!\d)/iu;
/** `Episode 7`, `Ep07`, `E07`, `#07` */
const EPISODE_ONLY = new RegExp(
  `(?:${START}(?:${EPISODE_WORD})[ :.]?|#)0*(\\d{1,4})(?!\\d)`,
  "iu",
);
/** `Title - 11 [1080p]`, `Title - 11v2`, `Title - 0060 - The name` */
const DASH = /(?:^|[^\s-])\s- 0*(\d{1,4})(?:-0*(\d{1,4}))?(?:v\d)?(?: ?(?:end|fin|final))?(?= *(?:$|[[({]|- |v\d))/i;
/** `[Group] Title [11][1080p]` */
const BRACKET_NUMBER = /\[0*(\d{1,4})(?:v\d)?(?: ?(?:end|fin))?\]/i;

const YEAR = /^(?:19|20)\d{2}$/;

/** What is a number and not an episode. */
const NOISE = [
  /\[[12] \d{2}\]/g,
  /[[(][0-9a-f]{8}[\])]/gi,
  /(?<!\d)\d{3,4}\s?x\s?\d{3,4}(?!\d)/gi,
  /(?<!\d)\d{3,4}[pi](?![a-z\d])/gi,
  /(?<![a-z\d])[xh] ?26[3-6](?!\d)/gi,
  /(?<!\d)\d{1,2} ?-?bits?(?![a-z])/gi,
  /(?<!\d)\d+(?: \d+)? ?(?:fps|hz|kbps|mbps|kb|mb|gb|gib|mib|ch)(?![a-z])/gi,
  /(?<![a-z])(?:dd|ddp|ddpa|dd\+|aac|e?ac-?3|dts|dts-?hd|hd|ma|opus|flac|truehd|atmos|mp3|mp4|hdr|sdr|4k|8k)\+? ?\d*(?: \d)?(?![a-z\d])/gi,
  /(?<!\d)[1257] [01](?: \d)?(?!\d)/g,
  /(?<![a-z])(?:part|pt|vol|disc|disk|cd|dvd)s? ?\d+(?!\d)/gi,
  /(?<![a-z\d])v\d(?!\d)/gi,
  /(?<!\d)(?:19|20)\d{2}(?!\d)/g,
];

const HAN = "一二三四五六七八九十";
/** `第2季`, `第二期`, `2nd Season`: the season; `第05話`: the episode. */
const said = (text: string) =>
  text
    .replace(/第\s*(?:0*(\d{1,2})|([一二三四五六七八九十]))\s*[季期]/g, (_, n?: string, han?: string) => ` S${n ?? HAN.indexOf(han!) + 1} `)
    .replace(/第\s*0*(\d{1,4}(?:-\d{1,4})?)\s*[話话集回]/g, " Ep$1 ")
    .replace(/(?<![a-z\d])(\d{1,2})(?:st|nd|rd|th) season(?![a-z])/gi, "S$1");

/** Dots and underscores stand for spaces; the numbers that need them are read first. */
const spaced = (text: string) =>
  said(text.replace(/[._]+/g, " ").replace(/[‐‑‒–—]/g, "-")).replace(/\s+/g, " ").trim();

const unique = (list: number[]) => [...new Set(list)];

const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** `E01E02`, `E01-E02`, `E01 & E02`, `S05E07-S05E08`. A word in full is the start of a
 *  title: `S02E01 - Episode 14`, `S03E02 eps3 1`, unless a sign joins the two. */
const LETTERED = /^(?:( - )| ?([-~&+,]|and )? ?)(?:s0*(\d{1,4}) ?)?ep?0*(\d{1,4})(?![\dpi])/i;
const WORDED = new RegExp(`^ ?(?:&|\\+|and ) ?(?:${EPISODE_WORD}) ?0*(\\d{1,4})(?![\\dpi])`, "iu");
const BARE = /^(?:([-~])0*(\d{1,3})| ?([&+]) ?0*(\d{1,3}))(?![a-z\d])/i;
const CROSSED = /^(?:x|-(?:\d{1,2}x)?)0*(\d{2,3})(?![a-z\d])/i;

/** Without a letter in front, a number further on than this is something else: `S05E01-24`. */
const NEAR = 3;
const MOST = 60;

/** The other episodes of the file, from what stands right after its first number.
 *  `pack`: it is the name of many files, a far number is the last one's. */
function more(
  first: number,
  after: string,
  { season, cross = false, pack = false }: { season?: number; cross?: boolean; pack?: boolean } = {},
): { episodes: number[]; read: number } {
  const episodes = [first];
  let rest = after;
  for (;;) {
    const last = episodes[episodes.length - 1];
    let next: number | null = null;
    let whole = "";
    let dash = false;
    const l = LETTERED.exec(rest);
    const p = l && (l[3] == null || Number(l[3]) === season) ? l : null;
    const w = p ? null : WORDED.exec(rest);
    const b = p || w ? null : BARE.exec(rest);
    const x = cross && !p ? CROSSED.exec(rest) : null;
    if (p) {
      next = Number(p[4]);
      whole = p[0];
      dash = p[2] === "-" || p[2] === "~";
    } else if (w) {
      next = Number(w[1]);
      whole = w[0];
    } else if (x) {
      next = Number(x[1]);
      whole = x[0];
      dash = x[0].startsWith("-");
    } else if (b) {
      next = Number(b[2] ?? b[4]);
      whole = b[0];
      dash = b[1] != null;
    }
    if (next == null || next <= last) break;
    if (next - last > (p || pack ? MOST : NEAR)) break;
    if (dash) episodes.push(...span(last + 1, next));
    else if (next === last + 1) episodes.push(next);
    else break;
    rest = rest.slice(whole.length);
    if (episodes.length > MOST) break;
  }
  return { episodes: unique(episodes), read: after.length - rest.length };
}

const FOLDER_SEASON = new RegExp(`${START}(?:${SEASON_WORD})[s\\s:-]{0,3}0*(\\d{1,4})(?!\\d)`, "giu");

/** The season a folder or a pack is for; null when it is for several, or not said. */
export function folderSeason(folder: string): number | null {
  const text = spaced(folder);
  const said = [...text.matchAll(FOLDER_SEASON)];
  if (said.length === 0) return /(?<![a-z])specials?(?![a-z])|^sps?$/i.test(text) && text.length < 20 ? 0 : null;
  const seasons = unique(said.map((m) => Number(m[1])));
  if (seasons.length > 1) return null;
  const last = said[said.length - 1];
  const after = text.slice(last.index! + last[0].length);
  // "Season 1-9", "Seasons 1 to 7", "Season 1 2 3 4", "S01-S09"
  if (/^\s*(?:-|~|&|\+|,|to|and|through|\s)\s*(?:s|season)?\s*0*\d{1,2}(?![\dpi]| ?(?:bits?|ch|k|fps)(?![a-z]))/i.test(after)) return null;
  return seasons[0];
}

/** What stands after the first of the numbers: the name of the show may be before it. */
function afterNumber(text: string, first: number | undefined): string {
  const at = first == null ? null : new RegExp(`(?<![a-z\\d])0*${first}(?:v\\d)?(?![a-z\\d])`, "i").exec(text);
  return at ? text.slice(at.index + at[0].length).replace(/^[ -]+/, "") : text;
}

/** The numbers left once everything that is not an episode is gone. */
function looseNumbers(text: string): number[] {
  let left = ` ${text} `;
  for (const noise of NOISE) left = left.replace(noise, " ");
  return [...left.matchAll(/(?<![a-z\d])(\d{1,4})(?:v\d)?(?![a-z\d])/gi)].map((m) => Number(m[1]));
}

/**
 * @param path the file, with its folders where they are known
 * @param pack the name of the pack: it says the season when the files do not
 * @param shared how many folders all the files of the pack are in: "TV + OVA + Specials"
 *   at the top says nothing of one of them
 * @param many it is the name of a release, not of a file: `S01E01-10` is ten files
 */
export function parseEpisodeName(path: string, pack?: string | null, shared = 0, many = false): EpisodeName {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  const file = (parts.pop() ?? "").replace(EXTENSION, "");
  const text = spaced(file);
  const own = [...parts.slice(shared), text].map(spaced);
  const junk = own.some((p) => JUNK.test(p));
  const special = SPECIAL.exec(text)?.[0].toLowerCase();
  const extra = junk || own.some((p) => SPECIAL.test(p));

  let folder: number | null = null;
  for (const name of [...parts.reverse(), pack ?? ""]) {
    folder = name ? folderSeason(name) : null;
    if (folder != null) break;
  }

  const named = (season: number | null, episodes: number[], rest: string): EpisodeName => ({
    season: season ?? folder,
    ownSeason: season != null,
    episodes,
    loose: [],
    extra: extra || (season ?? folder) === 0,
    junk,
    special,
    rest: rest.trim(),
  });

  const full = SEASON_EPISODE.exec(text);
  const glued = CAP.exec(text);
  // "Temp.5 Cap.507": the season is said twice.
  const twice =
    full && glued && glued.index > full.index && glued.index < full.index + full[0].length && glued[1] === full[1];
  if (full && !twice) {
    const after = text.slice(full.index + full[0].length);
    const { episodes, read } = more(Number(full[2]), after, { season: Number(full[1]), pack: many });
    return named(Number(full[1]), episodes, after.slice(read));
  }
  const cross = CROSS.exec(text);
  if (cross) {
    const after = text.slice(cross.index + cross[0].length);
    const { episodes, read } = more(Number(cross[2]), after, { cross: true, pack: many });
    return named(Number(cross[1]), episodes, after.slice(read));
  }
  const stuck = STUCK.exec(text);
  if (stuck) {
    const after = text.slice(stuck.index + stuck[0].length);
    const { episodes, read } = more(Number(stuck[2]), after, { season: Number(stuck[1]) });
    return named(Number(stuck[1]), episodes, after.slice(read));
  }
  const dots = BRACKET_DOTS.exec(file);
  if (dots) {
    const [first, last] = [Number(dots[2]), Number(dots[3] ?? dots[2])];
    if (last >= first && last - first <= 3) {
      return named(Number(dots[1]), span(first, last), spaced(file.slice(dots.index + dots[0].length)));
    }
  }
  if (glued) return named(Number(glued[1]), [Number(glued[2])], text.slice(glued.index + glued[0].length));
  const dash = SEASON_DASH.exec(text);
  if (dash) return named(Number(dash[1]), [Number(dash[2])], text.slice(dash.index + dash[0].length));

  const only = EPISODE_ONLY.exec(text);
  if (only) {
    const after = text.slice(only.index + only[0].length);
    const { episodes, read } = more(Number(only[1]), after);
    return named(null, episodes, after.slice(read));
  }

  const counted = DASH.exec(text) ?? BRACKET_NUMBER.exec(text);
  if (counted && !YEAR.test(counted[1])) {
    const from = Number(counted[1]);
    const to = counted[2] ? Number(counted[2]) : from;
    return {
      ...named(null, [], text.slice(counted.index + counted[0].length)),
      absolute: to > from && to - from <= 3 ? span(from, to) : [from],
      loose: looseNumbers(text),
    };
  }
  const one = CROSS_ONE.exec(text);
  if (one) return named(Number(one[1]), [Number(one[2])], text.slice(one.index + one[0].length));
  const loose = looseNumbers(text);
  return { ...named(null, [], afterNumber(text, loose[0])), loose };
}

/** For the log and the tests: `S5E1-2`, `#26`, `?`. */
export function sayEpisodeName(n: EpisodeName): string {
  const range = (list: number[]) => (list.length > 1 ? `${list[0]}-${list[list.length - 1]}` : String(list[0]));
  if (n.episodes.length > 0) return `${n.season == null ? "" : `S${n.season}`}E${range(n.episodes)}`;
  if (n.absolute?.length) return `${n.season == null ? "" : `S${n.season} `}#${range(n.absolute)}`;
  if (n.loose.length > 0) return `? (${n.loose.join(" ")})`;
  return "?";
}
