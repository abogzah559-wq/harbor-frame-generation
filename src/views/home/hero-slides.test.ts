import { describe, expect, it, vi } from "vitest";
import { keepShown, type Slide } from "./hero-slides";

vi.hoisted(() => vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} }));

const slide = (id: string, position: number, more: Partial<Slide["meta"]> = {}): Slide => ({
  meta: { id, type: "movie", name: id, background: `${id}.jpg`, ...more },
  rank: { label: "Movies", position },
});
const list = (...ids: string[]) => ids.map((id, i) => slide(id, i + 1));
const ids = (s: Slide[]) => s.map((x) => x.meta.id).join("");

describe("keepShown", () => {
  it("takes the new list as it is when nothing is on screen", () => {
    const next = list("a", "b");
    expect(keepShown([], 0, next)).toEqual({ slides: next, active: 0 });
  });
  it("keeps the slide on screen in its place and replaces the others", () => {
    const r = keepShown(list("a", "b", "c"), 1, list("x", "y", "z"));
    expect(ids(r.slides)).toBe("xby");
    expect(r.active).toBe(1);
    // The place in the week is the title's own, wherever its slide is.
    expect(r.slides.map((s) => s.rank.position)).toEqual([1, 2, 2]);
  });
  it("does not show the same title twice", () => {
    const r = keepShown(list("a", "b", "c"), 0, list("x", "a", "z"));
    expect(ids(r.slides)).toBe("axz");
    expect(r.active).toBe(0);
  });
  it("keeps the picture and name on screen, and adds a story that was missing", () => {
    const r = keepShown([slide("a", 1, { description: "" })], 0, [
      slide("a", 1, { background: "sharper.jpg", name: "other", description: "story" }),
      slide("b", 2),
    ]);
    expect(r.slides[0].meta).toMatchObject({ background: "a.jpg", name: "a", description: "story" });
  });
  it("does not hold on to one without a picture that is not wanted any more", () => {
    const none = slide("b", 2, { background: undefined });
    const r = keepShown([slide("a", 1), none], 1, list("x", "y"));
    expect(ids(r.slides)).toBe("xy");
    expect(r.active).toBe(0);
    expect(ids(keepShown([slide("a", 1), none], 1, [slide("x", 1), none]).slides)).toBe("xb");
  });
  it("copes with a shorter list", () => {
    const r = keepShown(list("a", "b", "c", "d", "e"), 4, list("x", "y"));
    expect(ids(r.slides)).toBe("xe");
    expect(r.active).toBe(1);
  });
  it("empties when there is nothing to show any more", () => {
    expect(keepShown(list("a"), 0, [])).toEqual({ slides: [], active: 0 });
  });
});
