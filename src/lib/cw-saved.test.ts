import { describe, expect, it } from "vitest";
import { belongsInCw } from "./cw-eligible";
import { withNewer } from "./cw-saved";
import type { LibraryItem } from "./stremio";

const item = (id: string, at: number): LibraryItem => ({
  _id: id,
  type: "movie",
  name: id,
  removed: false,
  temp: false,
  _ctime: new Date(at).toISOString(),
  _mtime: new Date(at).toISOString(),
});
const ids = (l: LibraryItem[]) => l.map((i) => i._id).join("");

describe("withNewer", () => {
  const saved = { at: 5000, items: [item("a", 4000), item("b", 3000)] };
  it("leaves the saved list alone when nothing was watched since", () => {
    expect(withNewer(saved, [item("a", 4000)])).toBe(saved.items);
  });
  it("puts what was watched since in front, once", () => {
    expect(ids(withNewer(saved, [item("b", 6000), item("c", 7000)]))).toBe("bca");
  });
  it("shows a title once when it was watched under another id", () => {
    const again = { ...item("x", 6000), name: "B" };
    expect(ids(withNewer(saved, [again]))).toBe("xa");
  });
  it("tells two series with Arabic names and the same number apart", () => {
    const list = { at: 5000, items: [{ ...item("a", 4000), name: "الهيبة 2" }] };
    expect(ids(withNewer(list, [{ ...item("x", 6000), name: "باب الحارة 2" }]))).toBe("xa");
    expect(ids(withNewer(list, [{ ...item("x", 6000), name: "الهيبة: 2" }]))).toBe("x");
  });
  it("does not take titles without a latin name for the same one", () => {
    const list = { at: 5000, items: [{ ...item("a", 4000), name: "فيلم" }] };
    expect(ids(withNewer(list, [{ ...item("b", 6000), name: "مسلسل" }]))).toBe("ba");
  });
});

describe("belongsInCw", () => {
  const started = (id: string, more: object = {}): LibraryItem => ({
    ...item(id, 6000),
    state: { timeOffset: 60_000, duration: 600_000 } as LibraryItem["state"],
    ...more,
  });
  it("takes what was started and not finished", () => {
    expect(belongsInCw(started("tt1"), false)).toBe(true);
    expect(belongsInCw(started("tt1", { removed: true }), false)).toBe(false);
  });
  it("leaves out live channels and files that are neither film nor series", () => {
    expect(belongsInCw(started("iptv:5"), false)).toBe(false);
    expect(belongsInCw(started("yt_id", { type: "other" }), false)).toBe(false);
  });
  it("leaves anime to its own room only when that is chosen", () => {
    expect(belongsInCw(started("kitsu:1"), false)).toBe(true);
    expect(belongsInCw(started("kitsu:1"), true)).toBe(false);
  });
});
