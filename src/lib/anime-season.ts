/**
 * The name of an anime taken apart. Every season of an anime is an entry of its
 * own on the anime sites, with the season written into the title in many ways:
 * "Attack on Titan Season 3 Part 2", "Boku no Hero Academia 2nd Season",
 * "Overlord III", "SPY×FAMILY Cour 2", "進撃の巨人 第2期".
 */

export type SeasonName = {
  /** what is left once the season is taken out */
  base: string;
  season?: number;
  /** of a season that was aired in two or three runs */
  part?: number;
  /** called "The Final Season", without a number */
  final?: boolean;
  /** what stands behind the season: "Arise from the Shadow" */
  subtitle?: string;
};

type Found = { at: number; end: number; season?: number; part?: number; final?: boolean };
type Rule = [RegExp, (m: RegExpExecArray) => Pick<Found, "season" | "part" | "final"> | null];

const WORDS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
const KANJI = "一二三四五六七八九十";
/** The Japanese keyboard has a letter of its own for each. */
const WIDE_ROMAN = "ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ";

const ORDINAL = `(\\d{1,2})(?:st|nd|rd|th)|(${WORDS.join("|")})`;
const NUMBER = `(\\d{1,2})(?!\\d)|(${COUNTS.join("|")})\\b|(${[...ROMAN].reverse().join("|")})\\b`;

function numberOf(...texts: Array<string | undefined>): number {
  const text = texts.find(Boolean) ?? "";
  if (/^\d+$/.test(text)) return Number(text);
  for (const list of [WORDS, COUNTS]) {
    const i = list.indexOf(text.toLowerCase());
    if (i >= 0) return i + 1;
  }
  const kanji = KANJI.indexOf(text);
  return kanji >= 0 ? kanji + 1 : ROMAN.indexOf(text.toUpperCase()) + 1;
}

const season = (m: RegExpExecArray) => ({ season: numberOf(...m.slice(1)) });
const part = (m: RegExpExecArray) => ({ part: numberOf(...m.slice(1)) });
const final = () => ({ final: true });

const SEASON_RULES: Rule[] = [
  [/\b(?:the\s+)?final\s+season\b|最終(?:シーズン|季|期)|ファイナルシーズン/i, final],
  [new RegExp(`\\bseason\\s*(?:${NUMBER})`, "i"), season],
  [new RegExp(`\\b(?:${ORDINAL})\\s*(?:season|series|シーズン)`, "i"), season],
  [/\bdai[-\s]?(\d{1,2})[-\s]ki\b/i, season],
  [new RegExp(`第?\\s*(\\d{1,2}|[${KANJI}])\\s*(?:期|シーズン|シリーズ)`), season],
  [/シーズン\s*(\d{1,2})/, season],
  [/(?:^|\s)S(\d{1,2})(?=\s*$|\s+(?:part|cour)\b)/i, season],
  [/\sR2(?=\s*$)/, () => ({ season: 2 })],
];

const PART_RULES: Rule[] = [
  [new RegExp(`\\b(?:part|cour)\\.?\\s*(?:${NUMBER})`, "i"), part],
  [new RegExp(`\\b(?:${ORDINAL})\\s+(?:part|cour)\\b`, "i"), part],
  [new RegExp(`第?\\s*(\\d{1,2}|[${KANJI}])\\s*(?:クール|部)`), part],
  [/\bzenpen\b|前[編篇]/i, () => ({ part: 1 })],
  [/\bk[oō]u?hen\b|後[編篇]/i, () => ({ part: 2 })],
];

/** A number at the end is the season ("Haikyu!! 2", "Overlord III"), except in
 *  a name that has one of its own. */
const LAST = /([\s!?！？])([2-9]|II|III|IV|V|VI|VII|VIII|IX)$/;
const NAMES_WITH_A_NUMBER = /(?:\b(?:no|nr|vol|ver|act|movie|film|episode|persona|fantasy|danganronpa|area|kaiju|apollo|macross|lupin|voltes)\.?|#|＃|№)$/i;

function find(rules: Rule[], text: string): Found | null {
  for (const [rx, read] of rules) {
    const m = rx.exec(text);
    const got = m && read(m);
    if (m && got) return { at: m.index, end: m.index + m[0].length, ...got };
  }
  return null;
}

const trimEnd = (text: string) => text.replace(/(?:[\s:：,、;([（]|\s[-–—~])+$/u, "");
const bare = (text: string) => text.replace(/^[\s:：,;\-–—~()[\]（）"“”'.]+|[\s:：,;\-–—~()[\]（）"“”]+$/gu, "");

/** One alphabet for the digits and the numerals, letter for letter: the places
 *  found in it are those of the title. */
const plain = (title: string) =>
  title
    .replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10))
    .replace(/\u00a0/g, " ");

export function splitSeason(title: string): SeasonName {
  const whole = title.trim().replace(/\s*([Ⅰ-Ⅹ])/g, (_, c: string) => ` ${ROMAN[WIDE_ROMAN.indexOf(c)]}`).replace(/\s*\(TV\)$/i, "");
  const text = plain(whole);
  const seasonAt = find(SEASON_RULES, text);
  const partAt = find(PART_RULES, seasonAt ? text.slice(0, seasonAt.at) + " ".repeat(seasonAt.end - seasonAt.at) + text.slice(seasonAt.end) : text);
  const cuts = [seasonAt, partAt].filter((f): f is Found => f != null).sort((a, b) => a.at - b.at);
  const from = cuts[0]?.at ?? text.length;
  let base = trimEnd(whole.slice(0, from));
  // Without a name before it, it is the name.
  if (!bare(base)) return { base: whole };
  let number = seasonAt?.season;
  if (!seasonAt) {
    const last = LAST.exec(plain(base));
    const before = last ? base.slice(0, last.index + 1).trimEnd() : "";
    if (last && bare(before) && !NAMES_WITH_A_NUMBER.test(before)) {
      number = numberOf(last[2]);
      base = trimEnd(before);
    }
  }
  const rest = cuts.map((cut, i) => bare(whole.slice(cut.end, cuts[i + 1]?.at))).filter(Boolean).join(" ");
  return {
    base,
    ...(number ? { season: number } : {}),
    ...(partAt?.part ? { part: partAt.part } : {}),
    ...(seasonAt?.final ? { final: true } : {}),
    ...(rest ? { subtitle: rest } : {}),
  };
}
