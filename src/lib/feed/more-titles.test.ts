import { describe, expect, it } from "vitest";
import type { Meta } from "@/lib/cinemeta";
import { growRow, withRow } from "./more-titles";

const metas = (...ids: number[]) => ids.map((i) => ({ id: `tt${i}`, type: "movie", name: `${i}` }) as Meta);
const row = (key: string, ...ids: number[]) => ({ key, metas: metas(...ids), page: 1, hasMore: true });

describe("further pages of a row", () => {
  it("adds only what is not there yet", () => {
    const r = growRow(row("a", 1, 2), metas(2, 3), 2, 30);
    expect(r.metas.map((m) => m.id)).toEqual(["tt1", "tt2", "tt3"]);
    expect([r.page, r.hasMore]).toEqual([2, true]);
  });
  it("is at its end when a page brings nothing new or it is full", () => {
    expect(growRow(row("a", 1, 2), metas(1), 2, 30).hasMore).toBe(false);
    const full = growRow(row("a", 1, 2), metas(3, 4, 5), 2, 4);
    expect([full.metas.length, full.hasMore]).toEqual([4, false]);
  });
  it("leaves lists alone that do not have the row", () => {
    const rows = [row("a", 1)];
    expect(withRow(rows, "b", (r) => r)).toBe(rows);
    expect(withRow(rows, "a", (r) => ({ ...r, page: 9 }))[0].page).toBe(9);
  });
});
