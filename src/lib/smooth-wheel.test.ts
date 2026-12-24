import { describe, expect, it } from "vitest";
import { follow, push, type Motion } from "./smooth-wheel";

const still: Motion = { at: 0, speed: 0, target: 0 };
/** The places of the page, frame by frame, after one notch. */
const run = (hz: number, ms: number, m = push(still, 100)) => {
  const seen = [m.at];
  for (let t = 1000 / hz; t <= ms + 0.01; t += 1000 / hz) seen.push((m = follow(m, 1000 / hz)).at);
  return seen;
};

describe("smooth wheel", () => {
  it("is at the same place at 60, 120 and 240 Hz", () => {
    const [a, b, c] = [60, 120, 240].map((hz) => run(hz, 200).at(-1)!);
    expect(b).toBeCloseTo(a, 6);
    expect(c).toBeCloseTo(a, 6);
  });

  it("answers in the first frame, gathers speed, and slows down to the end", () => {
    const seen = run(240, 700);
    const steps = seen.slice(1).map((x, i) => x - seen[i]);
    const fastest = steps.indexOf(Math.max(...steps));
    expect(steps[0]).toBeGreaterThan(0.7);
    expect(steps[fastest]).toBeGreaterThan(steps[0] * 1.2);
    for (let i = 1; i < steps.length; i++) expect(i <= fastest ? steps[i] >= steps[i - 1] : steps[i] <= steps[i - 1]).toBe(true);
  });

  it("never goes past the target and is there in about half a second", () => {
    const seen = run(60, 1000);
    expect(Math.max(...seen)).toBeLessThanOrEqual(100);
    expect(seen[Math.round(0.6 * 60)]).toBeGreaterThan(98.5);
  });

  it("keeps its speed when the wheel turns again", () => {
    let m = push(still, 100);
    for (let i = 0; i < 6; i++) m = follow(m, 16.7);
    const again = push(m, 100);
    expect(again.at).toBe(m.at);
    expect(again.target).toBe(200);
    expect(again.speed).toBeGreaterThan(m.speed);
  });
});
