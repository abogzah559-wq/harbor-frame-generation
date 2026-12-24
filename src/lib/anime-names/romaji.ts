/**
 * Japanese names in Arabic letters, as they are said: "Kimetsu no Yaiba" is
 * «كيميتسو نو يايبا». Every sound of Japanese has one place in this table, so
 * nothing is asked of anybody and nothing is translated.
 */
const CONSONANTS: Record<string, string> = {
  k: "ك", g: "غ", s: "س", sh: "ش", z: "ز", j: "ج", t: "ت", ts: "تس", ch: "تش", d: "د", n: "ن", h: "ه", f: "ف", b: "ب", p: "ب", m: "م", y: "ي", r: "ر", w: "و", v: "ف",
};
const START: Record<string, string> = { a: "ا", i: "إي", u: "أو", e: "إي", o: "أو" };
const INSIDE: Record<string, string> = { a: "ا", i: "ي", u: "و", e: "ي", o: "و" };

const SYLLABLE = /(k|g|s|sh|z|j|t|ts|ch|d|n|h|f|b|p|m|y|r|w|v)?(y)?([aiueo])/y;

const MARKS: Record<string, string> = { ā: "aa", ī: "ii", ū: "uu", ē: "ee", ō: "ou", â: "aa", î: "ii", û: "uu", ê: "ee", ô: "ou" };

const plain = (word: string) => word.toLowerCase().replace(/[āīūēōâîûêô]/g, (c) => MARKS[c]);

/** The sounds of a word; null when it is not a Japanese one. */
function sounds(word: string): Array<{ consonant: string; vowel: string }> | null {
  const out: Array<{ consonant: string; vowel: string }> = [];
  let i = 0;
  while (i < word.length) {
    // "kk", "nn", "tch": Arabic writes the letter once.
    if (word[i] === word[i + 1] && /[kgstdpbzjfhrmn]/.test(word[i])) i++;
    else if (word.startsWith("tch", i)) i++;
    SYLLABLE.lastIndex = i;
    const m = SYLLABLE.exec(word);
    if (m) {
      out.push({ consonant: (CONSONANTS[m[1]] ?? "") + (m[2] ? "ي" : ""), vowel: m[3] });
      i = SYLLABLE.lastIndex;
    } else if (word[i] === "n" || (word[i] === "m" && /[bpm]/.test(word[i + 1] ?? ""))) {
      out.push({ consonant: "ن", vowel: "" });
      i += word[i + 1] === "'" ? 2 : 1;
    } else return null;
  }
  return out;
}

export const isRomaji = (word: string): boolean => sounds(plain(word)) !== null;

function wordInArabic(word: string): string | null {
  const said = sounds(plain(word));
  if (!said) return null;
  let out = "";
  let last = "";
  for (const { consonant, vowel } of said) {
    if (!vowel) {
      out += consonant;
      last = "";
      continue;
    }
    // Long vowels are written once: "ou", "oo", "uu", "ei", "ii", "aa".
    const long = !consonant && ((last === "o" && /[ou]/.test(vowel)) || (last === "u" && vowel === "u") || (last === "e" && /[ei]/.test(vowel)) || (last === "i" && vowel === "i") || (last === "a" && vowel === "a"));
    if (long) continue;
    // After another vowel "a" needs no hamza: "ia" is «يا».
    if (consonant) out += consonant + INSIDE[vowel];
    else out += out ? INSIDE[vowel] : START[vowel];
    last = vowel;
  }
  return out === "ا" ? "آ" : out.replace(/^ا/, "أ").replace(/(ي|و)\1+/g, "$1");
}

/** A name in Japanese words. Words that are not Japanese come from `other`, and
 *  without one for them there is no name. */
export function romajiInArabic(name: string, other: (word: string) => string | undefined = () => undefined): string | null {
  let whole = true;
  const out = name.normalize("NFC").replace(/[\p{Script=Latin}'’]+/gu, (word) => {
    const w = word.replace(/’/g, "'");
    const arabic = other(w.toLowerCase()) ?? wordInArabic(w);
    if (arabic == null) whole = false;
    return arabic ?? word;
  });
  return whole && /[؀-ۿ]/.test(out) ? out.replace(/دكتور\./g, "دكتور").replace(/\s+/g, " ").trim() : null;
}
