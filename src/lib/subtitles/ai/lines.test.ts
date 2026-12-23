import { describe, expect, it } from "vitest";
import { dialogueOf, joinSpeakers, layoutArabic, needsNoTranslation, tidyArabic, withDirectionMarks } from "./lines";

describe("dialogueOf", () => {
  it("removes formatting and joins the lines of one speaker", () => {
    expect(dialogueOf("{\\an8}<i>We leave</i>\\Nat dawn.")).toEqual(["We leave at dawn."]);
    expect(dialogueOf("Tom &amp; Jerry&nbsp;won")).toEqual(["Tom & Jerry won"]);
  });

  it("keeps speakers apart", () => {
    expect(dialogueOf("- Where is he?\n- I don't\nknow.")).toEqual(["Where is he?", "I don't know."]);
    expect(dialogueOf("- Alone.")).toEqual(["Alone."]);
  });

  it("drops music, effects, labels, signs and drawings", () => {
    for (const t of ["♪ la la la ♪", "[door creaks]", "(sighs)", "...", "[music]\n♪", "# la la #"]) expect(dialogueOf(t)).toEqual([]);
    expect(dialogueOf("[whispering] Come here.")).toEqual(["Come here."]);
    expect(dialogueOf("MAN 2: Stop!")).toEqual(["Stop!"]);
    expect(dialogueOf("(I can't tell him.)")).toEqual(["I can't tell him."]);
    expect(dialogueOf("{\\p1}m 0 0 l 10 0")).toEqual([]);
    expect(dialogueOf("SHOP", "Signs")).toEqual([]);
    expect(dialogueOf("{\\pos(10,20)}Station", "Caption")).toEqual([]);
    expect(dialogueOf("{\\pos(10,20)}Hello", "Default")).toEqual(["Hello"]);
  });

  it("knows what needs no translation", () => {
    expect(needsNoTranslation("1998")).toBe(true);
    expect(needsNoTranslation("وين رحت؟")).toBe(true);
    expect(needsNoTranslation("قال OK")).toBe(false);
  });
});

describe("Arabic on screen", () => {
  it("removes stretching and hidden marks", () => {
    expect(tidyArabic("مرحبـــــاً \u202Bبك\u202C")).toBe("مرحباً بك");
  });

  it("puts punctuation where Arabic reads it", () => {
    expect(tidyArabic(".لن أذهب")).toBe("لن أذهب.");
    expect(tidyArabic("هل أنت بخير ?")).toBe("هل أنت بخير؟");
    expect(tidyArabic("نعم, سأعود; انتظر")).toBe("نعم، سأعود؛ انتظر");
    expect(tidyArabic("دفعت 1,500 ريال.")).toBe("دفعت 1,500 ريال.");
    expect(tidyArabic("...لا أعرف...")).toBe("...لا أعرف...");
    expect(tidyArabic("Hello, you?")).toBe("Hello, you?");
  });

  it("never exceeds two lines", () => {
    const long = "كنت أظن أننا سنصل قبل الفجر، لكن الطريق كان أطول مما توقعنا ولم نجد أحداً في الميناء";
    const two = layoutArabic(long).split("\n");
    expect(two).toHaveLength(2);
    expect(two.join(" ")).toBe(long);
    expect(Math.abs(two[0].length - two[1].length)).toBeLessThan(25);
    expect(layoutArabic("سطر أول\nسطر ثان\nسطر ثالث").split("\n").length).toBeLessThanOrEqual(2);
    expect(layoutArabic("- أين هو؟\n- لا أدري\nوالله")).toBe("- أين هو؟\n- لا أدري والله");
    expect(layoutArabic("قصير")).toBe("قصير");
  });

  it("shows two speakers with dashes", () => {
    expect(joinSpeakers(["أين هو؟", "لا أدري."])).toBe("- أين هو؟\n- لا أدري.");
    expect(withDirectionMarks("أ\nب")).toBe("\u202Bأ\u202C\n\u202Bب\u202C");
  });
});
