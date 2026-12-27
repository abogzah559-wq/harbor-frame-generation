import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isRushing, setRushing, whenCalm } from "./calm";

const page = {};
let frames: Array<() => void> = [];
const frame = () => frames.splice(0).forEach((f) => f());
beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => frames.push(f));
});
afterEach(() => {
  setRushing(page, false);
  while (frames.length > 0) frame();
  vi.unstubAllGlobals();
});

it("does at once what comes while the page is calm", () => {
  const run = vi.fn();
  whenCalm(run);
  expect(run).toHaveBeenCalledOnce();
});

it("keeps the rest until the page slows down, and does a few of them a frame", () => {
  setRushing(page, true);
  expect(isRushing()).toBe(true);
  const done: number[] = [];
  for (let n = 0; n < 7; n++) whenCalm(() => done.push(n));
  frame();
  expect(done).toEqual([]);
  setRushing(page, false);
  expect(done).toEqual([0, 1, 2]);
  frame();
  frame();
  expect(done).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

it("forgets what was taken back", () => {
  setRushing(page, true);
  const run = vi.fn();
  whenCalm(run)();
  setRushing(page, false);
  expect(run).not.toHaveBeenCalled();
});

it("is calm when the page and the row have both come to rest", () => {
  const row = {};
  setRushing(page, true);
  setRushing(row, true);
  const run = vi.fn();
  whenCalm(run);
  setRushing(page, false);
  expect(isRushing()).toBe(true);
  expect(run).not.toHaveBeenCalled();
  setRushing(row, false);
  expect(run).toHaveBeenCalledOnce();
});
