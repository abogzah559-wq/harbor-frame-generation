import { describe, expect, it } from "vitest";
import { placeInTitle, placeInWord, TATWEEL } from "./kashida";

const word = (w: string) => {
  const p = placeInWord(w);
  return p ? w.slice(0, p.at) + TATWEEL + w.slice(p.at) : null;
};
const title = (t: string) => {
  const at = placeInTitle(t);
  return at == null ? null : t.slice(0, at) + TATWEEL + t.slice(at);
};

describe("a word", () => {
  it("is drawn out after seen, sheen, sad and dad first", () => {
    expect(word("المسلسلات")).toBe("المسلسـلات");
    expect(word("مشاهدة")).toBe("مشـاهدة");
    expect(word("القصة")).toBe("القصـة");
  });
  it("then before a final teh marbuta, heh or dal", () => {
    expect(word("ثمانية")).toBe("ثمانيـة");
    expect(word("المكتبة")).toBe("المكتبـة");
    expect(word("جديد")).toBe("جديـد");
  });
  it("then before a final alef, lam or kaf", () => {
    expect(word("تحميل")).toBe("تحميـل");
    expect(word("قريبا")).toBe("قريبـا");
  });
  it("then at any other join", () => {
    expect(word("الأنمي")).toBe("الأنمـي");
    expect(word("البحث")).toBe("البحـث");
  });
  it("is left alone when it is short", () => {
    for (const w of ["فيلم".slice(0, 3), "عام", "من", "حفظ"]) expect(word(w)).toBeNull();
  });
  it("is never broken after a letter that does not join", () => {
    for (const w of ["أدوار", "وزارة", "إدارة", "داود"]) {
      const out = word(w);
      if (out) expect(out).not.toMatch(/[اأإآٱدذرزوؤةىء]\u0640/);
    }
    expect(word("ادوار")).toBeNull();
  });
  it("is never broken inside lam-alef or the name of God", () => {
    expect(word("الله")).toBeNull();
    expect(word("بالله")).toBeNull();
    expect(word("عبدالله")).toBeNull();
    for (const w of ["الأفلام", "سلامات", "الإعلانات", "لآلئها"]) expect(word(w) ?? "").not.toMatch(/ل\u0640[اأإآٱ]/);
  });
  it("keeps vowel marks with their letter", () => {
    expect(word("مُسَلْسَلٌ")).toBe("مُسَلْسَـلٌ");
  });
  it("is left alone with Latin letters or digits in it", () => {
    for (const w of ["Harbor", "مسلسلHD", "حلقة12", "١٢٣٤٥"]) expect(word(w)).toBeNull();
  });
});

describe("a title", () => {
  it("has one word drawn out, the one that suits it best", () => {
    expect(title("متابعة المشاهدة")).toBe("متابعة المشـاهدة");
    expect(title("قائمة المشاهدة")!.split(TATWEEL)).toHaveLength(2);
    expect(title("Harbor Boost")).toBeNull();
    expect(title("أفضل 10 مسلسلات")).toBe("أفضل 10 مسلسـلات");
  });
  it("counts offsets in the whole text", () => {
    expect(title("«الرئيسية»")).toBe("«الرئيسـية»");
  });
  it("is left alone when it is reading text", () => {
    expect(title("أصبحت السلطة متاحة للاستيلاء عليها بينما تتصادم عائلتان إجراميتان")).toBeNull();
  });
  it("is left alone when it already has a kashida", () => {
    expect(title("ثمانيــة")).toBeNull();
  });
});
