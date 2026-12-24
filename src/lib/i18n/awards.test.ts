import { expect, it } from "vitest";
import { awardCategory, awardWinner } from "./awards";
import { AWARD_WINNERS } from "./locales/ar-names/award-winners";

type Source = { categories: Record<string, { name: string; winners: { title: string }[] }> };
const SOURCES = Object.entries(import.meta.glob<Source>("../../data/*-awards.json", { import: "default", eager: true }))
  .map(([file, data]) => ({ file, categories: Object.values(data.categories) }));
const latin = (s: string) => /[A-Za-z]{2,}/.test(s) || !/[\u0600-\u06ff]/.test(s);

it.each(SOURCES)("every winner and every prize of $file is written in Arabic", ({ categories }) => {
  expect(categories.length).toBeGreaterThan(0);
  expect(categories.map((c) => awardCategory(c.name)).filter(latin)).toEqual([]);
  expect(categories.flatMap((c) => c.winners.map((w) => awardWinner(w.title))).filter(latin)).toEqual([]);
});

it("names a winner like the rest of the program does, or not at all", () => {
  expect(awardWinner("Vinland Saga")).toBe("فينلاند ساغا");
  expect(awardWinner("Attack on Titan: The Final Season Part 2")).toBe("أتاك أون تايتن · الموسم الأخير · الجزء 2");
  expect(awardWinner("Hideaki Anno")).toBe("هيدياكي أنو");
  expect(awardWinner("An Anime of Tomorrow")).toBe("An Anime of Tomorrow");
});

it("lists nobody who won nothing", () => {
  const titles = new Set(SOURCES.flatMap((s) => s.categories.flatMap((c) => c.winners.map((w) => w.title))));
  expect(Object.keys(AWARD_WINNERS).filter((t) => !titles.has(t))).toEqual([]);
});
