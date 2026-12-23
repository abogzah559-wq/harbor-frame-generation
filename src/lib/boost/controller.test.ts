import { describe, expect, it } from "vitest";
import {
  changed,
  mayRaise,
  newController,
  observe,
  pace,
  STEADY_SECONDS,
  type Controller,
  type Pace,
  type Sample,
  type Verdict,
} from "./controller";

const at = (t: number, o: Partial<Sample> = {}): Sample => ({ t, gpu: 60, ratio: 1, valid: true, ...o });

/** Run seconds of playback; returns every verdict that is not "hold". */
function play(c: Controller, from: number, seconds: number, limit: number, f: (i: number) => Partial<Sample>) {
  const out: Array<{ t: number; v: Verdict }> = [];
  for (let i = 0; i < seconds; i++) {
    const v = observe(c, at(from + i, f(i)), limit);
    if (v.action !== "hold") {
      out.push({ t: from + i, v });
      changed(c, from + i);
    }
  }
  return out;
}

describe("observe", () => {
  it("ignores lone 99 % peaks: an hour of the readings that made the old controller swing", () => {
    // Averages of 46–65 % with 99–100 % peaks, as recorded on an RTX 4070 Super.
    const base = [46, 52, 58, 65, 49, 61, 55];
    const readings = (i: number) => ({ gpu: i % 8 === 3 ? 99 + (i % 2) : base[i % base.length] });
    expect(play(newController(), 0, 3600, 90, readings)).toEqual([]);
  });

  it("goes down when the card is busy and frames come too slowly for 8 seconds", () => {
    const c = newController();
    play(c, 0, 30, 95, () => ({ gpu: 97 }));
    const hits = play(c, 30, 12, 95, () => ({ gpu: 98, ratio: 0.83 }));
    expect(hits).toHaveLength(1);
    expect(hits[0].t - 30).toBe(8);
    expect(hits[0].v).toMatchObject({ reason: "overload", ratio: 0.83 });
  });

  it("needs the 8 seconds in a row", () => {
    expect(play(newController(), 0, 300, 95, (i) => ({ gpu: 96, ratio: i % 7 === 6 ? 1 : 0.8 }))).toEqual([]);
  });

  it("does not judge pauses, seeks and buffering", () => {
    expect(play(newController(), 0, 600, 90, () => ({ gpu: 99, ratio: 0, valid: false }))).toEqual([]);
  });

  it("does not blame the plan for a short slow spell with a free card", () => {
    expect(play(newController(), 0, 15, 90, () => ({ gpu: 40, ratio: 0.8 }))).toEqual([]);
  });

  it("still helps when the GPU cannot be read", () => {
    const hits = play(newController(), 0, 30, 90, () => ({ gpu: null, ratio: 0.7 }));
    expect(hits).toHaveLength(1);
    expect(hits[0].t).toBe(20);
  });

  it("keeps total use under the limit + 5 points", () => {
    const hits = play(newController(), 0, 60, 80, () => ({ gpu: 88 }));
    expect(hits).toHaveLength(1);
    expect(hits[0].v).toMatchObject({ reason: "ceiling", gpu: 88 });
    expect(play(newController(), 0, 600, 80, () => ({ gpu: 84 }))).toEqual([]);
  });

  it("changes at most once in 3 minutes", () => {
    const hits = play(newController(), 0, 900, 80, () => ({ gpu: 99, ratio: 0.5 }));
    for (let i = 1; i < hits.length; i++) expect(hits[i].t - hits[i - 1].t).toBeGreaterThanOrEqual(180);
    expect(hits.length).toBeLessThanOrEqual(5);
  });
});

describe("mayRaise", () => {
  it("waits for 10 steady minutes and 15 points of room", () => {
    const c = newController();
    play(c, 0, STEADY_SECONDS + 1, 90, () => ({ gpu: 60 }));
    expect(mayRaise(c, STEADY_SECONDS + 1, 90, false)).toBe(true);
    expect(mayRaise(c, STEADY_SECONDS + 1, 70, false)).toBe(false);
    const early = newController();
    play(early, 0, 120, 90, () => ({ gpu: 60 }));
    expect(mayRaise(early, 120, 90, false)).toBe(false);
    expect(mayRaise(early, 120, 90, true)).toBe(true);
  });
});

describe("pace", () => {
  const run = (rate: number, speed = 1, seconds = 10) => {
    const p: Pace = [];
    let r: ReturnType<typeof pace> = { ratio: null, jumped: false };
    for (let i = 0; i <= seconds; i++) r = pace(p, i, 100 + i * rate, speed);
    return r;
  };
  it("reads normal playback as 1, at any speed", () => {
    expect(run(1).ratio).toBeCloseTo(1, 5);
    expect(run(1.5, 1.5).ratio).toBeCloseTo(1, 5);
  });
  it("reads a filter that delivers 52 of 60 frames as 0.87", () => {
    expect(run(52 / 60).ratio).toBeCloseTo(0.867, 2);
  });
  it("starts over after a seek in either direction", () => {
    for (const to of [500, 3]) {
      const p: Pace = [];
      for (let i = 0; i < 6; i++) pace(p, i, 100 + i, 1);
      expect(pace(p, 6, to, 1)).toEqual({ ratio: null, jumped: true });
      expect(pace(p, 7, to + 1, 1)).toEqual({ ratio: null, jumped: false });
    }
  });
});
