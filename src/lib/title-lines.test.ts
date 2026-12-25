import { describe, expect, it } from "vitest";
import { linesOf, partsOf, subSize } from "./title-lines";

/** Every letter 10 wide, and so is a space. */
const set = (name: string, room: number) => {
  const words = name.split(" ");
  const widths = words.map((w) => w.length * 10);
  return linesOf(words, widths, 10, name.length * 10, room);
};

describe("the parts of a name", () => {
  it("has the name first and what it says more after it", () => {
    expect(partsOf("سبايدر مان: لا طريق للعودة")).toEqual({ main: "سبايدر مان", sep: ": ", sub: "لا طريق للعودة" });
    expect(partsOf("Alien - Romulus").sub).toBe("Romulus");
    expect(partsOf("أتاك أون تايتن · الموسم الأخير · الجزء 2")).toMatchObject({ main: "أتاك أون تايتن", sub: "الموسم الأخير · الجزء 2" });
  });
  it("leaves alone what is one name", () => {
    for (const name of ["Se7en", "3:10 to Yuma", "Re:ZERO", "Spider-Man", "ديون", "X: First Class", "Mission: Impossible", "المهمة: مستحيلة"]) expect(partsOf(name)).toEqual({ main: name, sep: "", sub: "" });
    expect(partsOf("Mission: Impossible - Fallout")).toMatchObject({ main: "Mission: Impossible", sub: "Fallout" });
  });
  it("loses nothing", () => {
    for (const name of ["A New: Hope", "Dune - Part Two", "Fate/stay night: Unlimited Blade Works · 2"]) {
      const { main, sep, sub } = partsOf(name);
      expect(main + sep + sub).toBe(name);
    }
  });
});

describe("the lines of a name", () => {
  it("is one line where there is room, a little smaller where there is almost room", () => {
    expect(set("aaaa bbbb", 200)).toEqual([{ text: "aaaa bbbb", size: 1 }]);
    const [only, ...none] = set("aaaa bbbb", 80);
    expect(none).toEqual([]);
    expect(only.size).toBeCloseTo(80 / 90);
  });
  it("is two lines of one width when it is longer", () => {
    const words = "ميزاميتارا سايكيو سوبي تو أوتشوسين موتشي";
    const lines = set(words, 260);
    expect(lines.map((l) => l.text).join(" ")).toBe(words);
    expect(lines).toHaveLength(2);
    const [a, b] = lines.map((l) => l.text.length * 10 * l.size);
    expect(a).toBeCloseTo(b);
    expect(a).toBeLessThanOrEqual(260);
  });
  it("never has more than two, and stays in its room", () => {
    const long = "one two three four five six seven eight nine ten eleven twelve thirteen";
    for (const room of [120, 300, 500]) {
      const lines = set(long, room);
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const l of lines) expect(l.text.length * 10 * l.size).toBeLessThanOrEqual(room + 0.01);
    }
  });
  it("leaves no small word at the end of a line that belongs to the next", () => {
    expect(set("aaaaaa aaa in bbbbbb bbbb", 160)[0].text.endsWith(" in")).toBe(false);
  });
  it("does not make a very long word tiny because the other one is short", () => {
    const word = "Donaudampfschifffahrtsgesellschaft";
    expect(set(`${word} 97`, 200)).toEqual([{ text: `${word} 97`, size: 200 / 370 }]);
    const [a, b] = set("aaaaaaaaaaaaaaa bbbb cc", 150);
    expect(Math.min(a.size, b.size)).toBeGreaterThan(0.65);
  });
  it("makes one word smaller", () => {
    expect(set("aaaaaaaaaaaaaaaaaaaa", 100)).toEqual([{ text: "aaaaaaaaaaaaaaaaaaaa", size: 0.5 }]);
  });
});

it("the rest under a name is as wide as the name when it nearly is", () => {
  expect(subSize(1000, 430, 1000, 0.1)).toBeCloseTo(0.43);
  expect(subSize(200, 430, 1000, 0.1)).toBeCloseTo(0.42);
  expect(subSize(5000, 430, 1000, 0.15)).toBeGreaterThanOrEqual(0.15);
});
