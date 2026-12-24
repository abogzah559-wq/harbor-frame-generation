/**
 * Kashida for short display text: one word of a title is drawn out with
 * tatweel (U+0640), which the Thmanyah font turns into its long letter forms.
 *
 * Works on positions only. The text itself is never changed: `<Kashida>`
 * draws the tatweel as generated content, so copying, find-in-page and screen
 * readers get the original.
 */

export const TATWEEL = "\u0640";

/** Titles longer than this are reading text, not display text. */
const MAX_TITLE = 32;
const MIN_LETTERS = 4;

/** Letters that join the letter after them. */
const JOINS_NEXT = new Set("بتثجحخسشصضطظعغفقكلمنهيئ");
const NEVER_JOINS = "ء";
const ALEF = new Set("اأإآٱ");
const MARK = /[\u064B-\u065F\u0670]/;
const ARABIC_WORD = /^[\u0621-\u063A\u0641-\u064A\u064B-\u065F\u0670\u0671]+$/;

export type Stretch = {
  /** Offset in the text after which the tatweel goes. */
  at: number;
  /** How well the place suits a kashida, 3 (best) to 0. */
  rank: number;
};

/** The best place to draw out one word, if it has one. */
export function placeInWord(word: string): Stretch | null {
  if (!ARABIC_WORD.test(word)) return null;
  const letters: Array<{ c: string; end: number }> = [];
  for (let i = 0; i < word.length; i++) {
    if (MARK.test(word[i])) {
      if (letters.length > 0) letters[letters.length - 1].end = i + 1;
    } else {
      letters.push({ c: word[i], end: i + 1 });
    }
  }
  const bare = letters.map((l) => l.c).join("");
  if (letters.length < MIN_LETTERS || bare.includes("لله")) return null;

  let best: Stretch | null = null;
  const last = letters.length - 1;
  for (let i = 0; i < last; i++) {
    const { c, end } = letters[i];
    const next = letters[i + 1].c;
    if (!JOINS_NEXT.has(c) || next === NEVER_JOINS) continue;
    if (c === "ل" && ALEF.has(next)) continue;
    const final = i + 1 === last;
    const rank = "سشصض".includes(c) ? 3 : final && "ةهد".includes(next) ? 2 : final && "الك".includes(next) ? 1 : 0;
    // Later is better between equals: a stretch reads best near the word's end.
    if (!best || rank >= best.rank) best = { at: end, rank };
  }
  return best;
}

/**
 * Where to draw out a title: one place, in the word that suits it best.
 * Null when nothing fits or the text is too long to be a title.
 */
export function placeInTitle(text: string): number | null {
  if (text.length > MAX_TITLE || text.includes(TATWEEL)) return null;
  let best: { at: number; rank: number; length: number } | null = null;
  for (const m of text.matchAll(/[^\s\p{P}]+/gu)) {
    const place = placeInWord(m[0]);
    if (!place) continue;
    if (!best || place.rank > best.rank || (place.rank === best.rank && m[0].length > best.length)) {
      best = { at: m.index + place.at, rank: place.rank, length: m[0].length };
    }
  }
  return best?.at ?? null;
}
