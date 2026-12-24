import { describe, expect, it } from "vitest";
import { rowLayout } from "./row-layout";

const inWindow = (w: number) => w - 2 * Math.min(72, Math.max(20, w * 0.032));

describe("rowLayout", () => {
  it("fills the row from end to end, whatever its length and shape", () => {
    for (let width = 700; width < 3800; width += 13)
      for (const shape of ["portrait", "person", "landscape", "rank", "wide"] as const) {
        const { count, cell, gap } = rowLayout(width, shape === "portrait" ? 144 : 240, shape);
        expect(count * cell + (count - 1) * gap).toBeCloseTo(width, 4);
        expect(gap).toBeGreaterThanOrEqual(12);
        expect(gap).toBeLessThanOrEqual(24);
      }
  });

  it("makes posters nine tenths of the other cards on the common large screens", () => {
    for (const w of [1920, 2048, 2560]) {
      const other = rowLayout(inWindow(w), 144, "person");
      const poster = rowLayout(inWindow(w), 144, "portrait");
      expect(poster.cell / other.cell).toBeCloseTo(0.9, 3);
      expect(poster.count).toBeGreaterThan(other.count);
    }
  });

  it("stays within a few pixels of that everywhere else", () => {
    for (const w of [1024, 1280, 1366, 1440, 1536, 1600, 1707, 3440, 3840]) {
      const other = rowLayout(inWindow(w), 144, "person").cell;
      const poster = rowLayout(inWindow(w), 144, "portrait").cell;
      expect(Math.abs(poster - other * 0.9)).toBeLessThan(10);
    }
  });
});
