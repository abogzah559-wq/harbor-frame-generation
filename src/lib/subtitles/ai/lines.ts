/** Cleaning: what of a subtitle line is worth translating, and how the Arabic is shown. */

export type RawCue = { start: number; end: number; text: string; style?: string };

const SIGN_STYLE = /sign|typeset|\bts\b|song|karaoke|kara\b|lyric|romaji|kanji|opening|ending|credit|\b(op|ed)\d*\b/i;
const SPEECH_STYLE = /^(\*?default|main|dialog|italic|narrat|normal)/i;
const NOTE = /[♪♫♬♩]/;
const DASH = /^\s*(?:[-–—‐]|>>+)\s*/;
const WORDS = /[\p{L}\p{N}]/u;
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LETTER_BUT_ARABIC = /[^\P{L}\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/u;
const HIDDEN_MARKS = /[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const TATWEEL = /\u0640+/g;

const ENTITIES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function plain(raw: string): string {
  return raw
    .replace(/\{[^}]*\}/g, "")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/\\N/g, "\n")
    .replace(/\\[nh]/g, " ")
    .replace(/&(?:#(\d+)|([a-z]+));/gi, (m, code, name) => (code ? String.fromCodePoint(+code) : (ENTITIES[name.toLowerCase()] ?? m)))
    .replace(HIDDEN_MARKS, "");
}

const squeeze = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * The dialogue of one subtitle line, one entry per speaker. Empty when there
 * is nothing to translate: music, sound effects, on-screen signs, drawings.
 */
export function dialogueOf(raw: string, style = ""): string[] {
  if (/\\p[1-9]/.test(raw)) return [];
  if (style && SIGN_STYLE.test(style)) return [];
  if (style && /\\(?:pos|move|org)\s*\(/.test(raw) && !SPEECH_STYLE.test(style)) return [];
  const text = plain(raw)
    .replace(/\[[^\]]*\]/g, "")
    // "(sighs)" is an effect, "(I can't tell him.)" is a thought
    .replace(/\(([^)]*)\)/g, (_, inner: string) => (/^["“']?[A-Z][a-z']* .*[.?!…]["”']?$/s.test(inner.trim()) ? inner : ""))
    .replace(/（[^）]*）/g, "")
    .trim();
  if (!text) return [];

  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const speakers: string[] = [];
  const dashes = lines.filter((l) => DASH.test(l)).length;
  for (const line of lines) {
    const starts = DASH.test(line);
    const body = line.replace(DASH, "");
    if (speakers.length === 0 || (starts && dashes > 1)) speakers.push(body);
    else speakers[speakers.length - 1] += ` ${body}`;
  }
  return speakers
    .map((s) => squeeze(s.replace(/^[A-Z][A-Z0-9 .'’#&-]{1,30}:\s*/, "")))
    .filter((s) => s && !(NOTE.test(s) || /^#.*#$/.test(s)) && WORDS.test(s));
}

/** Text that needs no translation: already Arabic, or only numbers. */
export function needsNoTranslation(text: string): boolean {
  if (!/\p{L}/u.test(text)) return true;
  return ARABIC.test(text) && !LETTER_BUT_ARABIC.test(text);
}

export function hasArabicLetters(text: string): boolean {
  return ARABIC.test(text);
}

/** One line of Arabic as it should read: no stretching, Arabic punctuation on the right side. */
export function tidyArabic(line: string): string {
  let s = line.replace(HIDDEN_MARKS, "").replace(TATWEEL, "");
  if (!ARABIC.test(s)) return squeeze(s);
  // Files made for players without Arabic support keep the final mark in front.
  const lead = /^([.،,!؟?…:]+)\s*(?=[\u0600-\u06FF])/.exec(s);
  if (lead && !/[.،,!؟?…:]\s*$/.test(s)) s = s.slice(lead[0].length) + lead[1];
  if (/[\u0600-\u06FF.،!؟?…]\s*-$/.test(s) && !DASH.test(s)) s = `- ${s.replace(/\s*-$/, "")}`;
  return squeeze(
    s
      .replace(/\?/g, "؟")
      .replace(/;/g, "؛")
      .replace(/,(?!\d)/g, "،")
      .replace(/\s+([.،!؟؛:…])/g, "$1"),
  );
}

const ONE_LINE = 42;

/** Breaks at the space that leaves both halves closest in length. */
export function balance(text: string): string {
  if (text.length <= ONE_LINE) return text;
  const middle = text.length / 2;
  let best = -1;
  let cost = Infinity;
  for (let i = text.indexOf(" "); i !== -1; i = text.indexOf(" ", i + 1)) {
    const stop = /[.،!؟؛:…]/.test(text[i - 1] ?? "");
    const c = Math.abs(i - middle) - (stop ? 6 : 0);
    if (c < cost) {
      cost = c;
      best = i;
    }
  }
  return best < 0 ? text : `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

/** Arabic subtitle text on at most two lines. */
export function layoutArabic(text: string): string {
  const lines = text.split("\n").map(tidyArabic).filter(Boolean);
  if (lines.length === 0) return "";
  if (lines.length === 1) return balance(lines[0]);
  if (lines.length === 2) return lines.join("\n");
  const speakers = lines.reduce<string[]>((out, l) => {
    if (out.length === 0 || DASH.test(l)) out.push(l);
    else out[out.length - 1] += ` ${l}`;
    return out;
  }, []);
  if (speakers.length === 2) return speakers.join("\n");
  return balance(lines.join(" "));
}

/** The translated speakers of one cue as shown text. */
export function joinSpeakers(speakers: string[]): string {
  if (speakers.length <= 1) return layoutArabic(speakers[0] ?? "");
  return layoutArabic(speakers.map((s) => `- ${s.replace(DASH, "")}`).join("\n"));
}

/** Right-to-left marks for players that draw the file themselves. */
export function withDirectionMarks(text: string): string {
  return text
    .split("\n")
    .map((l) => `\u202B${l}\u202C`)
    .join("\n");
}
