import { expect, test } from "vitest";
import { isRomaji, romajiInArabic } from "./romaji";

test.each([
  ["Kimetsu no Yaiba", "كيميتسو نو يايبا"],
  ["Shingeki no Kyojin", "شينغيكي نو كيوجين"],
  ["Boku no Hero Academia", null],
  ["Tensei Shitara Slime Datta Ken", null],
  ["Gintama", "غينتاما"],
  ["Mushoku Tensei", "موشوكو تينسي"],
  ["Haikyuu!!", "هايكيو!!"],
  ["Kakkou no Iinazuke", "كاكو نو إينازوكي"],
  ["Ansatsu Kyoushitsu", "أنساتسو كيوشيتسو"],
  ["Matchi", "ماتشي"],
  ["Shin'ichi", "شينيتشي"],
  ["Shōjo Kakumei Utena", "شوجو كاكومي أوتينا"],
])("%s", (name, arabic) => expect(romajiInArabic(name)).toBe(arabic));

test("a word that is not Japanese comes from elsewhere", () => {
  const words: Record<string, string> = { slime: "سلايم" };
  expect(romajiInArabic("Tensei Shitara Slime Datta Ken", (w) => words[w])).toBe("تينسي شيتارا سلايم داتا كين");
  expect(isRomaji("slime")).toBe(false);
  expect(isRomaji("ken")).toBe(true);
});
