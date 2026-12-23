import { describe, expect, it } from "vitest";
import {
  choosePlan,
  evenRates,
  FACTOR_MAX,
  FACTOR_MIN,
  factorFromUse,
  filterSizes,
  fraction,
  learn,
  margin,
  planAt,
  sizeClass,
  stepDown,
  type Calib,
  type Media,
  type PlanInput,
} from "./planner";

/** ×2 output fps, as the first calibration counted: half of it is generated. */
const doubled = (fps720: number, fps1080: number): Calib => ({ gen720: fps720 / 2, gen1080: fps1080 / 2 });

// Measured on an RTX 4070 Super.
const CARDS: Record<string, Calib> = {
  "4.6": doubled(205.7, 83.5),
  "4.22-lite": doubled(153.9, 68.5),
  "4.25-lite, 3 threads": doubled(139.3, 64.3),
  "4.25-lite, 4 threads": doubled(136.6, 61.3),
  "4.26, 3 threads": doubled(163.8, 76.9),
  "4.26, 4 threads": doubled(128.8, 59.6),
};
const auto = (maxGpu = 90): PlanInput => ({ procRes: "auto", fgMode: "auto", multiplier: 2, target: 60, maxGpu });
const film: Media = { srcHeight: 1080, srcFps: 23.976, refresh: 240 };

describe("choosePlan", () => {
  it("runs 1080p films at full size with RIFE 4.6, at the best rate the card can hold", () => {
    const p = choosePlan(auto(), CARDS["4.6"], film);
    expect(p).toMatchObject({ height: 1080, maxHeight: 0, outFps: 48, num: 2, den: 1 });
    // 60 fps out of 24 generates 48 frames a second; this card was measured
    // at 41.75. Choosing it anyway is what made playback stutter.
    const sixty = p.ladder.find((s) => s.height === 1080 && s.outFps === 60)!;
    expect(sixty.share).toBeGreaterThan(1);
  });

  it("takes 1080p at 60 fps as soon as the card is measured fast enough", () => {
    const p = choosePlan(auto(), { gen720: 150, gen1080: 62 }, film);
    expect(p).toMatchObject({ height: 1080, outFps: 60, num: 5, den: 2 });
  });

  it("never drops under 900p on that card, with any model", () => {
    for (const [name, c] of Object.entries(CARDS)) expect(choosePlan(auto(), c, film).height, name).toBeGreaterThanOrEqual(900);
  });

  it("stays at 900p or more even with the lowest stored correction", () => {
    expect(choosePlan(auto(), CARDS["4.6"], film, FACTOR_MIN).height).toBeGreaterThanOrEqual(900);
  });

  it("asks for no more than the limit allows", () => {
    for (const c of Object.values(CARDS))
      for (const limit of [50, 60, 70, 80, 90, 95]) {
        const p = choosePlan(auto(limit), c, film);
        if (!p.overBudget) expect(p.gpu).toBeLessThanOrEqual(limit);
      }
  });

  it("uses more of the card when the limit goes up", () => {
    const share = (l: number) => choosePlan(auto(l), CARDS["4.6"], film);
    expect(share(95).height * share(95).outFps).toBeGreaterThan(share(50).height * share(50).outFps);
  });

  it("never makes frames the screen cannot show", () => {
    for (const refresh of [50, 60, 75, 120, 144, 165, 240, 360])
      for (const srcFps of [23.976, 25, 29.97, 50, 59.94])
        for (const fgMode of ["auto", "fixed", "target"] as const)
          for (const sync of ["display", "audio"] as const) {
            const p = choosePlan({ ...auto(), fgMode, multiplier: 4, target: 240 }, { gen720: 2000, gen1080: 1000 }, { srcHeight: 1080, srcFps, refresh, sync });
            if (!p.idle) expect(p.outFps, `${srcFps} on ${refresh} ${fgMode} ${sync}`).toBeLessThanOrEqual(refresh + 0.5);
          }
  });

  it("makes nothing when the video already fills the screen", () => {
    expect(choosePlan(auto(), CARDS["4.6"], { srcHeight: 1080, srcFps: 59.94, refresh: 60 }).idle).toBe(true);
  });

  it("works on 4K at 1080p, with the speed measured for 4K", () => {
    const uhd = choosePlan(auto(), { ...CARDS["4.6"], gen1080Uhd: 36 }, { ...film, srcHeight: 2160 });
    expect(uhd.maxHeight).toBe(uhd.height);
    expect(uhd.height).toBeLessThanOrEqual(1080);
    expect(uhd.share).toBeLessThanOrEqual(margin(90));
  });

  it("fits wide 4K films into 1920 pixels across, not 1080 rows", () => {
    const p = choosePlan(auto(), { gen720: 200, gen1080: 90 }, { ...film, srcWidth: 3840, srcHeight: 1600 });
    expect(p).toMatchObject({ srcHeight: 2160, height: 1080, rows: 800, maxHeight: 800 });
  });

  it("plans a 1920×800 film like the 1080p film it is", () => {
    const p = choosePlan(auto(), CARDS["4.6"], { ...film, srcWidth: 1920, srcHeight: 800 });
    expect(p).toMatchObject({ srcHeight: 1080, height: 1080, maxHeight: 0 });
    const full = choosePlan(auto(), CARDS["4.6"], film);
    const same = p.ladder.find((s) => s.height === 1080 && s.outFps === 48)!;
    expect(same.share).toBeLessThan(full.share);
    expect(same.share).toBeGreaterThan(full.share * 0.68);
  });

  it("skips steps that failed on this PC", () => {
    const first = choosePlan(auto(), CARDS["4.6"], film);
    const p = choosePlan(auto(), CARDS["4.6"], film, 1, (s) => s.height === first.height && s.outFps === first.outFps);
    expect(p.index).not.toBe(first.index);
    expect(p.share).toBeLessThanOrEqual(margin(90));
  });

  it("keeps the user's own rate when it fits, and falls back when it does not", () => {
    expect(choosePlan({ ...auto(), fgMode: "fixed", multiplier: 2 }, CARDS["4.6"], film).outFps).toBeCloseTo(47.95, 1);
    const heavy = choosePlan({ ...auto(), fgMode: "target", target: 240 }, { gen720: 60, gen1080: 27 }, film);
    expect(heavy.outFps).toBeLessThanOrEqual(60);
  });

  it("says so when even the lightest step is too much", () => {
    const p = choosePlan(auto(), { gen720: 9, gen1080: 4 }, film);
    expect(p.overBudget).toBe(true);
    expect(p.height).toBe(540);
  });
});

describe("rates", () => {
  it("divides the refresh rate on fixed screens", () => {
    expect(evenRates(23.976, 240, "display")).toEqual([120, 80, 60, 48]);
    expect(evenRates(23.976, 165, "display")).toEqual([82.5, 55]);
  });
  it("multiplies the source on variable-refresh screens", () => {
    expect(evenRates(24, 165, "audio")).toEqual([120, 96, 72, 48]);
  });
});

describe("fraction", () => {
  it("keeps as many source frames as it can", () => {
    expect(fraction(60 / 23.976)).toEqual({ num: 5, den: 2 });
    expect(fraction(48 / 23.976)).toEqual({ num: 2, den: 1 });
    expect(fraction(80 / 23.976)).toEqual({ num: 10, den: 3 });
    expect(fraction(120 / 23.976)).toEqual({ num: 5, den: 1 });
  });
  it("stays within what display sync absorbs", () => {
    for (const refresh of [50, 60, 72, 75, 90, 100, 120, 144, 155, 165, 175, 180, 200, 240, 360])
      for (const src of [23.976, 24, 25, 29.97, 30, 50, 59.94])
        for (const f of evenRates(src, refresh, "display")) {
          const { num, den } = fraction(f / src);
          expect(Math.abs((src * num) / den / f - 1), `${src} → ${f}`).toBeLessThan(0.002);
        }
  });
});

describe("sizes", () => {
  it("names films by the box they fill", () => {
    expect(sizeClass(1920, 800)).toBe(1080);
    expect(sizeClass(1440, 1080)).toBe(1080);
    expect(sizeClass(3840, 1600)).toBe(2160);
  });
  it("keeps the head start window inside mpv's limits and memory", () => {
    const pl = { outFps: 60, srcFps: 23.976 };
    expect(filterSizes(1, 3, pl)).toEqual({ conc: 60, buffered: 1 });
    expect(filterSizes(2, 3, { ...pl, outFps: 120 }).conc).toBe(96);
    expect(filterSizes(0, 2, pl)).toEqual({ conc: 3, buffered: 10 });
    expect(filterSizes(1, 3, pl, 2).buffered).toBe(2);
  });
});

describe("ladder steps", () => {
  const plan = choosePlan(auto(), CARDS["4.6"], film);
  it("goes down one step that is at least 10 % lighter", () => {
    const i = stepDown(plan);
    expect(plan.ladder[i]).toMatchObject({ height: 900, outFps: 48 });
  });
  it("ends at the bottom", () => {
    const lightest = plan.ladder.reduce((b, s, i) => (s.share < plan.ladder[b].share ? i : b), 0);
    expect(stepDown(planAt(plan.ladder, lightest, auto(), CARDS["4.6"], film))).toBe(-1);
  });
});

describe("learn", () => {
  it("stays between its limits however bad the readings are", () => {
    let f = 1;
    for (let i = 0; i < 50; i++) f = learn(f, 0.1);
    expect(f).toBeCloseTo(FACTOR_MIN, 6);
    for (let i = 0; i < 50; i++) f = learn(f, 9);
    expect(f).toBeCloseTo(FACTOR_MAX, 6);
    expect(learn(0.9, Number.NaN)).toBe(0.9);
  });
  it("finds the unused part of a card: a low reading leads to a better plan", () => {
    const c: Calib = { gen720: 130, gen1080: 56 };
    const first = choosePlan(auto(), c, film);
    expect(first.outFps).toBe(48);
    let f = 1;
    for (let i = 0; i < 4; i++) f = learn(f, factorFromUse(first, 40));
    expect(choosePlan(auto(), c, film, f)).toMatchObject({ height: 1080, outFps: 60 });
  });
});
