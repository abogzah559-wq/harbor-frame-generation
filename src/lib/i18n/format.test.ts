import { describe, expect, it } from "vitest";
import { trackLanguage, trackLanguages } from "./format";

describe("the language of a sound, a subtitle or a source", () => {
  it.each([
    ["ara", "العربية"],
    ["en-US", "الإنجليزية"],
    ["Japanese", "اليابانية"],
    ["pt-BR", "البرتغالية (البرازيل)"],
    ["Latino", "الإسبانية (أمريكا اللاتينية)"],
    // Not in the list of the subtitles.
    ["mon", "المنغولية"],
    ["MN", "المنغولية"],
    ["Multi", "متعدد"],
    ["Unknown", "غير معروف"],
  ])("%s is %s", (lang, name) => expect(trackLanguage(lang)).toBe(name));

  it("a name that nobody knows stays as it is", () => expect(trackLanguage("Klingon (fan)")).toBe("Klingon (fan)"));
  it("each language is said once", () => expect(trackLanguages(["en", "English", "fre"])).toBe("الإنجليزية، الفرنسية"));
});
