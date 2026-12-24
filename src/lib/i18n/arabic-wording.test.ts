import { describe, expect, it } from "vitest";
import ar from "./locales/ar";
import { t } from "./translate";

const entries = Object.entries(ar).filter(([, text]) => /[\u0600-\u06ff]/.test(text));
const with_ = (rule: RegExp) => entries.filter(([, text]) => rule.test(text)).map(([key, text]) => `${key} → ${text}`);

describe("the Arabic of the interface follows one hand", () => {
  it("does not end its own texts in dots", () => {
    expect(with_(/(?<!\n4\. )(\.\.\.|…)$/)).toEqual([]);
  });

  it("keeps a plus on its Latin word", () => {
    expect(with_(/[A-Za-z]\+(?![\w\u200e+]| [A-Za-z]|ة\})/)).toEqual([]);
  });

  it("does not tear a prefix from its word at the end of a line", () => {
    expect(with_(/(?<![\u0600-\u06ff])(?:و|ف)?(?:[بلك]|ال)ـ /)).toEqual([]);
    expect(with_(/(?<!\S)وـ? [A-Za-z]/)).toEqual([]);
  });

  it("has one kind of quotation mark, one spelling and one word for a unit", () => {
    expect(with_(/(?<![\w\u0600-\u06ff(])'[^']+'/)).toEqual([]);
    expect(with_(/(?<![\u0600-\u06ff])جاري /)).toEqual([]);
    expect(with_(/[\d}] (?:KB|MB|GB)\b|ميجا(?![\u0600-\u06ff])/)).toEqual([]);
    expect(with_(/انقر|البثوث|المُ?رح[ِّ]*ل/)).toEqual([]);
  });

  it("writes the services as they write themselves", () => {
    expect(with_(/SIMKL|OMDB|TRAKT|LETTERBOXD|THETVDB|MDBLIST/)).toEqual([]);
  });

  it("shows an episode the same way everywhere", () => {
    expect(t("S{s} E{e}", { s: 1, e: 7 })).toBe("م1 ح7");
    expect(t("E{n}", { n: 7 })).toBe("ح7");
    expect(t("S{s}", { s: 1 })).toBe("م1");
  });
});
