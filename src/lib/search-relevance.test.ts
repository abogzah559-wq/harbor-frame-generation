import { expect, it } from "vitest";
import { answersSearch } from "./search-relevance";

it.each([
  ["Breaking Bad", "بريكنج باد", "Breaking Bad", true],
  ["El Camino: A Breaking Bad Movie", "بريكنج باد", "breaking bad", true],
  ["Bad Boys", "بريكنج باد", "Breaking Bad", false],
  ["The Founder", "المؤسس عثمان", "Founder Othman", false],
  ["Establishment: Osman", "المؤسس عثمان", "Founder Othman", false],
  ["Spider-Man: No Way Home", "سبايدرمان", "Spider-Man", true],
  ["Spider-Man: No Way Home", "سبايدرمان", "Spiderman", true],
  ["Dragonball Evolution", "دراغون بول", "Dragon Ball", true],
  ["Bad Moms", "بريكنج باد", "Breakingbad", false],
  ["Amélie", "أميلي", "Amelie", true],
  ["Game of Thrones", "صراع العروش", "Game of Thrones", true],
  ["Avengers: Endgame", "المنتقمون", "The Avenger", true],
  ["It", "إت", "It", true],
  ["Itaewon Class", "إت", "It", false],
  ["مسلسل المؤسس عثمان", "المؤسس عثمان", "Founder Othman", true],
  ["مسلسل عثمان", "المؤسس عثمان", "Founder Othman", false],
  ["أتاك أون تايتن", "اتاك اون تايتن", "Attack on Titan", true],
  ["ناروتو شيبودن", "ناروتو شيبودين", "Naruto Shippuden", true],
  ["ناروتو شيبودن", "بوروتو", "Boruto", false],
])("%s for %s (%s): %s", (name, typed, translated, want) => {
  expect(answersSearch(name, typed, translated)).toBe(want);
});
