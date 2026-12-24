import { beforeEach, expect, it, vi } from "vitest";

const DAY = 24 * 3600 * 1000;
let learned: typeof import("./learned");
beforeEach(async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  vi.resetModules();
  learned = await import("./learned");
});
const key = (model: string, card = "Card 1.0") => `${model}|-1|4|half|${card}`;

it("starts a model with what another one showed on the same card", () => {
  const { factorOf, setFactor, markFailed, failedSteps } = learned;
  expect(factorOf(key("4.26"), 0)).toBe(1);
  setFactor(key("4.26"), 1.13, 0);
  expect(factorOf(key("4.25-lite"), 0)).toBe(1.13);
  expect(factorOf(key("4.25-lite", "Card 2.0"), 0)).toBe(1); // another driver
  expect(factorOf(key("4.25-lite"), 8 * DAY)).toBe(1); // too long ago
  setFactor(key("4.25-lite"), 0.9, 1);
  expect([factorOf(key("4.26"), 1), factorOf(key("4.25-lite"), 1)]).toEqual([1.13, 0.9]);
  // What failed belongs to the model alone.
  const step = { height: 1080, cols: 1920, rows: 1080, outFps: 48, num: 2, den: 1, share: 0.9 };
  markFailed(key("4.26"), step, null, false, 1);
  expect([failedSteps(key("4.26"), 90, 2)(step), failedSteps(key("4.25-lite"), 90, 2)(step)]).toEqual([true, false]);
  expect(factorOf(key("4.26"), 2)).toBe(1.13);
});

it("does not mix cards whose name is not known", () => {
  learned.setFactor(key("4.26", ""), 1.1, 0);
  expect(learned.factorOf(key("4.6", ""), 0)).toBe(1);
});
