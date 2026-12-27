import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AHEAD, RowReach } from "./row-reach";

let frames: Array<() => void> = [];
const all = () => {
  while (frames.length > 0) frames.splice(0).forEach((f) => f());
};
beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => frames.push(f));
});
afterEach(() => {
  all();
  vi.unstubAllGlobals();
});

/** A row of 60 cards that shows 6 of them, and the ones that were drawn, in order. */
function row() {
  const reach = new RowReach();
  const drawn: number[] = [];
  for (let c = 0; c < 60; c++) reach.when(c, () => drawn.push(c));
  return { reach, drawn, sorted: () => [...drawn].sort((a, b) => a - b) };
}
const upTo = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);

it("draws the visible cards and a few beside them while the row stands", () => {
  const { reach, sorted } = row();
  reach.move(0, 6, 0);
  all();
  expect(sorted()).toEqual(upTo(0, 6 + AHEAD));
});

it("draws two widths of the row ahead, the way it is moved", () => {
  const { reach, drawn, sorted } = row();
  reach.move(0, 6, 1);
  all();
  expect(sorted()).toEqual(upTo(0, 18));
  drawn.length = 0;
  reach.move(40, 6, -1);
  all();
  expect(sorted()).toEqual(upTo(28, 49));
});

it("draws what is in sight first, and two cards a frame", () => {
  const { reach, drawn } = row();
  reach.move(20, 6, 1);
  expect(drawn).toHaveLength(2);
  frames.splice(0).forEach((f) => f());
  frames.splice(0).forEach((f) => f());
  expect(drawn).toHaveLength(6);
  expect(drawn.every((c) => c >= 20 && c < 26)).toBe(true);
});

it("tells a card that comes later at once when its place has been reached", () => {
  const { reach } = row();
  reach.move(0, 6, 1);
  const call = vi.fn();
  reach.when(17, call);
  expect(call).toHaveBeenCalledOnce();
  reach.when(18, call);
  expect(call).toHaveBeenCalledOnce();
});

it("forgets a card that went away", () => {
  const { reach } = row();
  const call = vi.fn();
  reach.when(5, call)();
  reach.move(0, 6, 0);
  all();
  expect(call).not.toHaveBeenCalled();
});
