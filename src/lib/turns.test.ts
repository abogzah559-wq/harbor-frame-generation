import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { turns } from "./turns";

describe("a few jobs per frame", () => {
  let frames: Array<() => void> = [];
  const frame = () => {
    const now = frames;
    frames = [];
    now.forEach((f) => f());
  };
  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => frames.push(f));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("does the first ones at once and the others in order, frame by frame", () => {
    const inTurn = turns(2);
    const done: number[] = [];
    for (const n of [1, 2, 3, 4, 5]) inTurn(() => done.push(n));
    expect(done).toEqual([1, 2]);
    frame();
    expect(done).toEqual([1, 2, 3, 4]);
    frame();
    expect(done).toEqual([1, 2, 3, 4, 5]);
  });

  it("goes on after a job that fails", () => {
    const told = vi.fn();
    vi.stubGlobal("reportError", told);
    const inTurn = turns(1);
    const done: number[] = [];
    inTurn(() => done.push(1));
    inTurn(() => {
      throw new Error("broken");
    });
    inTurn(() => done.push(3));
    frame();
    frame();
    expect(done).toEqual([1, 3]);
    expect(told).toHaveBeenCalledOnce();
  });

  it("rests when there is nothing to do, and starts again", () => {
    const inTurn = turns(2);
    const done: number[] = [];
    inTurn(() => done.push(1));
    frame();
    expect(frames).toHaveLength(0);
    for (const n of [2, 3, 4]) inTurn(() => done.push(n));
    expect(done).toEqual([1, 2, 3]);
    frame();
    expect(done).toEqual([1, 2, 3, 4]);
  });

  it("asks before every frame how many there are to be", () => {
    let some = 3;
    const inTurn = turns(() => some);
    const done: number[] = [];
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) inTurn(() => done.push(n));
    expect(done).toHaveLength(3);
    some = 1;
    frame();
    expect(done).toHaveLength(4);
    some = 4;
    frame();
    expect(done).toHaveLength(8);
  });

  it("forgets a job that was taken back", () => {
    const inTurn = turns(1);
    const done: number[] = [];
    inTurn(() => done.push(1));
    inTurn(() => done.push(2))();
    inTurn(() => done.push(3));
    frame();
    expect(done).toEqual([1, 3]);
  });
});
