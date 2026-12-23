import { describe, expect, it } from "vitest";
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
});
