import { describe, expect, it } from "vitest";
import { firstEnabled, lastEnabled, moveActive, placeList, searchable, typeAhead } from "./dropdown-keys";

const list = (...labels: string[]) => labels.map((label) => ({ label, disabled: label.startsWith("#") }));

describe("moveActive", () => {
  it("steps, stops at the ends and skips disabled options", () => {
    const o = list("a", "#b", "c", "d");
    expect(moveActive(o, 0, 1)).toBe(2);
    expect(moveActive(o, 2, -1)).toBe(0);
    expect(moveActive(o, 0, -1)).toBe(0);
    expect(moveActive(o, 3, 1)).toBe(3);
    expect(moveActive(o, 0, 10)).toBe(3);
  });
  it("falls back to the nearest enabled option when the end is disabled", () => {
    expect(moveActive(list("a", "b", "#c"), 0, 10)).toBe(1);
    expect(moveActive(list("#a", "b", "c"), 2, -10)).toBe(1);
    expect(moveActive(list("#a", "#b"), 0, 1)).toBe(0);
  });
  it("finds the first and last enabled option", () => {
    expect(firstEnabled(list("#a", "b", "c"))).toBe(1);
    expect(lastEnabled(list("a", "b", "#c"))).toBe(1);
  });
});

describe("typeAhead", () => {
  it("ignores hamza, diacritics and the leading ال", () => {
    const o = list("الإنجليزية", "الألمانية", "العربية", "فرنسية");
    expect(typeAhead(o, "ا", 0)).toBe(1);
    expect(typeAhead(o, "ان", 0)).toBe(0);
    expect(typeAhead(o, "عر", 0)).toBe(2);
    expect(typeAhead(o, "العر", 0)).toBe(2);
    expect(typeAhead(o, "ف", 0)).toBe(3);
    expect(searchable("مُؤقَّتة")).toBe(searchable("مؤقته"));
  });
  it("walks through options with the same first letter and wraps", () => {
    const o = list("Speakers", "Headset", "SPDIF");
    expect(typeAhead(o, "s", 0)).toBe(2);
    expect(typeAhead(o, "ss", 2)).toBe(0);
    expect(typeAhead(o, "sp", 0)).toBe(0);
    expect(typeAhead(o, "zz", 0)).toBe(-1);
  });
  it("never lands on a disabled option", () => {
    expect(typeAhead([{ label: "ab", disabled: true }, { label: "ac" }], "a", -1)).toBe(1);
  });
});

describe("placeList", () => {
  const view = { width: 1000, height: 600 };
  const at = (top: number) => ({ left: 700, right: 900, top, bottom: top + 44 });
  it("opens below when it fits", () => {
    const p = placeList(at(100), { width: 200, height: 300 }, view, true);
    expect(p).toMatchObject({ top: 150, left: 700, width: 200, maxHeight: 300 });
  });
  it("opens above near the bottom edge, limited to the room there", () => {
    const p = placeList(at(500), { width: 200, height: 800 }, view, true);
    expect(p.top).toBeUndefined();
    expect(p.bottom).toBe(106);
    expect(p.maxHeight).toBe(486);
  });
  it("grows away from the edge the text starts at and stays on screen", () => {
    expect(placeList(at(100), { width: 400, height: 100 }, view, true).left).toBe(500);
    expect(placeList(at(100), { width: 400, height: 100 }, view, false).left).toBe(592);
  });
});
