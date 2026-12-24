import { hasArabic, normalizeArabic } from "@/lib/iptv/rtl";

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const SMALL = new Set(["the", "a", "an", "of", "and", "in", "on", "to", "at", "for", "from", "with", "by", "part", "season", "series", "movie", "film"]);

/** One letter more, less or different, in words long enough to bear it. */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1);
}

/** The words of an Arabic name, however its hamzas are written. */
export const arabicWords = (name: string): string[] => plain(normalizeArabic(name)).split(" ");

/** Whether a title is called exactly what is typed in Arabic. */
export const isCalled = (name: string, typed: string): boolean =>
  hasArabic(name) && arabicWords(name).join(" ") === arabicWords(typed).join(" ");

/** All the words typed are in the name, give or take a letter of the long ones. */
export function arabicNameHas(name: string[], typed: string): boolean {
  return arabicWords(typed).every((w) => name.some((own) => own.includes(w) || near(own, w)));
}

/** A search typed in Arabic reaches the English catalogs translated, and they answer with anything that
 *  shares a word with the translation. This keeps the names that hold all of its words. */
export function answersSearch(name: string, typed: string, translated: string): boolean {
  if (hasArabic(name)) return arabicNameHas(arabicWords(name), typed);
  const words = plain(translated).split(" ").filter((w) => w && !SMALL.has(w));
  const own = plain(name).split(" ");
  if (words.length === 0) return plain(name) === plain(translated);
  // "Spiderman" for "Spider-Man", "Dragonball" for "Dragon Ball"
  const joined = own.join("");
  return words.every((w) => own.some((o) => near(o, w)) || (w.length > 5 && joined.includes(w))) || (words.length > 1 && own.includes(words.join("")));
}
