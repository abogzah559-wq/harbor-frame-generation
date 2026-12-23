import { describe, expect, it } from "vitest";
import { addSpan, nextBlock, quickLines, readUntil, readyAhead, type Level, type PlanLine, type Span } from "./window";

const plan = (n: number, every: number, level: (i: number) => Level = () => 0): PlanLine[] =>
  Array.from({ length: n }, (_, i) => ({ start: i * every, end: i * every + 3, level: level(i), quickAsked: false, blockAsked: false }));

describe("quickLines", () => {
  it("asks for the next lines without Arabic, only close ones", () => {
    expect(quickLines(plan(100, 4), 100)).toEqual(Array.from({ length: 15 }, (_, i) => 25 + i));
    expect(quickLines(plan(100, 10), 100)).toEqual([10, 11, 12, 13, 14, 15, 16]);
    expect(quickLines(plan(100, 4, (i) => (i < 30 ? 1 : 0)), 100)[0]).toBe(30);
  });
});

describe("nextBlock", () => {
  const all = Infinity;
  it("takes six minutes from the viewer", () => {
    const b = nextBlock(plan(500, 4), 100, 2, all)!;
    expect(b.lines[0]).toBe(25);
    expect(b.lines.at(-1)).toBe((100 + 360) / 4 - 1);
  });

  it("waits while five minutes are ready, then asks for the next six", () => {
    const lines = plan(500, 4, (i) => (i * 4 < 460 ? 2 : 0));
    expect(nextBlock(lines, 100, 2, all)).toBeNull();
    const b = nextBlock(lines, 165, 2, all)!;
    expect(b.lines[0] * 4).toBe(460);
    expect(b.until).toBe(820);
  });

  it("waits for lines that are still being read", () => {
    expect(nextBlock(plan(20, 4), 0, 2, 80)).toBeNull();
    expect(nextBlock(plan(20, 4), 0, 2, 80, true)!.lines).toHaveLength(20);
    expect(nextBlock(plan(20, 4), 0, 2, 360)!.lines).toHaveLength(20);
  });

  it("counts Google lines as missing for Gemini only", () => {
    const lines = plan(50, 4, () => 1);
    expect(nextBlock(lines, 0, 1, all)).toBeNull();
    expect(nextBlock(lines, 0, 2, all)!.lines).toHaveLength(50);
  });
});

describe("spans", () => {
  it("merges what touches and finds how far the file is known", () => {
    let s: Span[] = [];
    s = addSpan(s, 0, 60);
    s = addSpan(s, 300, 400);
    s = addSpan(s, 60, 120);
    expect(s).toEqual([[0, 120], [300, 400]]);
    expect(readUntil(s, 50)).toBe(120);
    expect(readUntil(s, 200)).toBe(200);
    s = addSpan(s, 110, Infinity);
    expect(readUntil(s, 200)).toBe(Infinity);
  });

  it("tells how much is ready", () => {
    expect(readyAhead(plan(100, 4, (i) => (i < 50 ? 1 : 0)), 100, 400)).toBe(100);
  });
});
