/**
 * What an addon wrote about a source, without what the row already shows in its
 * own words: resolution, size, sound, languages. The name of the file and
 * anything only the addon knows (the site it comes from) are left.
 */
import type { ParsedStream } from "./types";

const FACT = new RegExp(
  `^(?:${[
    "[\\d.,]*[kmgt]i?b(?:/s)?",
    "8k|4k|2k|uhd|fhd|hd|sd|\\d{3,4}[pi]",
    "blu-?ray|remux|web|web-?dl|web-?rip|hdtv|hd-?rip|br-?rip|bd-?rip|dvd(?:-?rip)?|cam|hd-?cam|ts|hd-?ts|tc|scr",
    "hevc|avc|av1|vp9|xvid|[xh]\\.?26[45]|(?:8|10)[ -]?bit",
    "sdr|hdr|hdr10\\+?|dv|dolby|vision|hlg",
    "atmos|true-?hd|dts(?:[-:]?(?:hd|x))?|ma|dd|ddp|dd\\+|e?-?ac-?3|aac|flac|opus|mp3|pcm|stereo|mono|[1257]\\.[01](?:\\.\\d)?",
    "cached|instant|ready|download|multi|dual|audio|multi-?audio|dubbed|sub(?:bed|s)?",
    "(?:rd|tb|trb|ad|pm|dl)[+⚡✅]?",
    "[\\d.,+]*",
  ].join("|")})$`,
  "i",
);
const MARKS = "[\\p{Extended_Pictographic}\\p{Regional_Indicator}\\u{FE0F}\\u{200D}]";
/** A mark begins the next fact; so do these signs between words. */
const BETWEEN = new RegExp(`(?=(?<!${MARKS})\\p{Extended_Pictographic})|\\s+[|·•/]\\s+|\\s{2,}|\\t`, "u");
const EDGES = new RegExp(`^(?:${MARKS}|[\\s()[\\]{},;:|·•/~-])+|(?:${MARKS}|[\\s()[\\]{},;:|·•/~-])+$`, "gu");
/** What the name of a release has and a sentence does not. */
const RELEASE = /\b(?:(?:19|20)\d\d|\d{3,4}p|s\d\d(?:e\d+)?|[xh]\.?26[45]|hevc|web-?dl|webrip|blu-?ray)\b/i;
const MARK = new RegExp(MARKS, "u");
const FILE = /\.(?:mkv|mp4|m4v|avi|ts|webm|mov|wmv)$/i;

const lines = (text: string | undefined) => (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
const bare = (text: string) => text.replace(EDGES, "");

/** The name of the file or of the torrent: the one thing two sources with the same facts differ in. */
export function releaseName(s: ParsedStream): string {
  const said = s.behaviorHints?.filename ?? s.behaviorHints?.fileName;
  if (said?.trim()) return said.trim();
  const all = [...lines(s.title), ...lines(s.description)];
  const file = all.find((l) => FILE.test(l));
  return bare(file?.split("/").at(-1) ?? all.find((l) => RELEASE.test(l) && !MARK.test(bare(l)) && bare(l).split(/[\s.]+/).length > 3) ?? "");
}

/** The lines of the addon that say something the row does not. */
export function extraLines(s: ParsedStream): string[] {
  const release = releaseName(s).toLowerCase();
  const own = [s.addonName, ...s.addonName.split(/\s*\|\s*/), ...s.audioLanguages].map((w) => w.toLowerCase());
  const known = (part: string) => {
    const text = bare(part).toLowerCase();
    return !text || own.includes(text) || text.split(/\s+/).every((w) => FACT.test(bare(w)) || own.includes(bare(w)));
  };
  const out = [...lines(s.name), ...lines(s.title?.trim() ? s.title : s.description)].flatMap((line) => {
    if (bare(line).toLowerCase() === release || (release && line.toLowerCase().endsWith(`/${release}`))) return [];
    const parts = line.split(BETWEEN).map((p) => p.trim());
    const left = parts.filter((p) => !known(p));
    return left.length === 0 ? [] : [left.length === parts.length ? line : left.join("  ")];
  });
  return [...new Set(out)];
}
