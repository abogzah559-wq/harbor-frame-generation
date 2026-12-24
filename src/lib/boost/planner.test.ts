import { describe, expect, it } from "vitest";
import {
  BASE_LOAD,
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
  speedAt,
  stepDown,
  type Calib,
  type Media,
  type Plan,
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
const auto = (maxGpu = 90): PlanInput => ({ procRes: "auto", allowSmaller: false, fgMode: "auto", multiplier: 2, target: 60, maxGpu });
const film: Media = { srcHeight: 1080, srcFps: 23.976, refresh: 240 };

describe("choosePlan", () => {
  it("runs 1080p films at full size with RIFE 4.6, at the best rate the card can hold", () => {
    const p = choosePlan(auto(), CARDS["4.6"], film);
    expect(p).toMatchObject({ height: 1080, maxHeight: 0, outFps: 48, num: 2, den: 1 });
    // Five times 24 generates 96 frames a second; this card was measured at 41.75.
    expect(p.ladder[0]).toMatchObject({ height: 1080, outFps: 120 });
    expect(p.ladder[0].share).toBeGreaterThan(1);
  });

  it("takes more frames as soon as the card is measured fast enough", () => {
    expect(choosePlan(auto(), { gen720: 320, gen1080: 130 }, film)).toMatchObject({ height: 1080, outFps: 120, num: 5, den: 1 });
    expect(choosePlan(auto(), { gen720: 150, gen1080: 62 }, { ...film, refresh: 60 })).toMatchObject({ height: 1080, outFps: 60, num: 5, den: 2 });
  });

  it("stays at 1080p on that card, with any model and any stored correction", () => {
    for (const [name, c] of Object.entries(CARDS))
      for (const factor of [FACTOR_MIN, 1, FACTOR_MAX]) expect(choosePlan(auto(), c, film, factor), name).toMatchObject({ height: 1080, maxHeight: 0 });
  });

  it("goes to 900p there only when the user allowed it", () => {
    const heavy = CARDS["4.26, 4 threads"];
    expect(choosePlan(auto(80), heavy, film)).toMatchObject({ height: 1080, overBudget: true });
    expect(choosePlan({ ...auto(80), allowSmaller: true }, heavy, film)).toMatchObject({ height: 900, maxHeight: 900, outFps: 48, overBudget: false });
  });

  it("asks for no more than the limit allows", () => {
    for (const c of Object.values(CARDS))
      for (const limit of [50, 60, 70, 80, 90, 95]) {
        const p = choosePlan(auto(limit), c, film);
        if (p.overBudget) continue;
        const lightest = p.ladder.every((s) => s.share >= p.share);
        expect(p.gpu).toBeLessThanOrEqual(lightest ? BASE_LOAD + (limit - BASE_LOAD) * 1.1 : limit);
      }
  });

  it("tries the lightest step when only the estimate is a little over the limit", () => {
    const card: Calib = { gen720: 60.3, gen1080: 25.27, gen1080Uhd: 25.55 };
    const padded: Media = { srcHeight: 1088, srcWidth: 1920, srcFps: 23.976, refresh: 240 };
    // 95 % by the estimate, 83 to 89 % when it was measured.
    expect(choosePlan(auto(90), card, padded, 1.13)).toMatchObject({ outFps: 48, overBudget: false });
    const tight: Calib = { gen720: 66, gen1080: 28.5 };
    expect(choosePlan(auto(90), tight, film)).toMatchObject({ height: 1080, outFps: 48, overBudget: false });
    expect(choosePlan(auto(90), tight, film).gpu).toBe(94);
    // Not what has failed here, not twice what the card can do, not a much lower limit.
    expect(choosePlan(auto(90), tight, film, 1, () => true).overBudget).toBe(true);
    expect(choosePlan(auto(90), tight, { ...film, srcHeight: 2160 }).overBudget).toBe(true);
    expect(choosePlan(auto(80), tight, film).overBudget).toBe(true);
  });

  it("uses more of the card when the limit goes up", () => {
    const rate = (l: number) => choosePlan(auto(l), { gen720: 320, gen1080: 130 }, film).outFps;
    expect([rate(50), rate(95)]).toEqual([48, 120]);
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

  it("works on 1440p and 4K at their own size where the card is fast enough", () => {
    expect(choosePlan(auto(), { gen720: 260, gen1080: 110 }, { ...film, srcHeight: 1440 })).toMatchObject({ height: 1440, cols: 2560, rows: 1440, maxHeight: 0, outFps: 48, overBudget: false });
    expect(choosePlan(auto(), { gen720: 1200, gen1080: 500 }, { ...film, srcHeight: 2160 })).toMatchObject({ height: 2160, rows: 2160, maxHeight: 0, outFps: 48, overBudget: false });
  });

  it("says 4K is too much for a card of today, and does it at 1080p only when that is allowed", () => {
    const card = { ...CARDS["4.6"], gen1080Uhd: 36 };
    const uhd = { ...film, srcHeight: 2160 };
    expect(choosePlan(auto(), card, uhd)).toMatchObject({ rows: 2160, maxHeight: 0, overBudget: true, gpu: 100 });
    for (const p of [choosePlan({ ...auto(), allowSmaller: true }, card, uhd), choosePlan({ ...auto(), procRes: "1080" }, card, uhd)]) {
      expect(p).toMatchObject({ height: 1080, cols: 1920, maxHeight: 1080, overBudget: false });
      expect(p.share).toBeLessThanOrEqual(margin(90));
    }
  });

  it("fits wide 4K films into 1920 pixels across, not 1080 rows", () => {
    const p = choosePlan({ ...auto(), procRes: "1080" }, { gen720: 200, gen1080: 90 }, { ...film, srcWidth: 3840, srcHeight: 1600 });
    expect(p).toMatchObject({ srcHeight: 2160, height: 1080, cols: 1920, rows: 800, maxHeight: 800 });
  });

  it("takes the user's 720p as a limit for new frames, and 1088 rows for the 1080p they are", () => {
    expect(choosePlan({ ...auto(), procRes: "720" }, CARDS["4.6"], film)).toMatchObject({ height: 720, cols: 1280, maxHeight: 720 });
    expect(choosePlan({ ...auto(), procRes: "720" }, CARDS["4.6"], { ...film, srcHeight: 480 })).toMatchObject({ rows: 480, maxHeight: 0 });
    expect(choosePlan({ ...auto(), procRes: "1080" }, CARDS["4.6"], { ...film, srcHeight: 1088 })).toMatchObject({ rows: 1088, maxHeight: 0 });
  });

  it("plans a 1920×800 film like the 1080p film it is", () => {
    const p = choosePlan(auto(), CARDS["4.6"], { ...film, srcWidth: 1920, srcHeight: 800 });
    expect(p).toMatchObject({ srcHeight: 1080, height: 1080, maxHeight: 0 });
    const full = choosePlan(auto(), CARDS["4.6"], film);
    const same = p.ladder.find((s) => s.height === 1080 && s.outFps === 48)!;
    expect(same.share).toBeLessThan(full.share);
    expect(same.share).toBeGreaterThan(full.share * 0.68);
  });

  it("skips steps that failed on this PC, and says so when none is left", () => {
    const strong = { gen720: 320, gen1080: 130 };
    const first = choosePlan(auto(), strong, film);
    expect(first.outFps).toBe(120);
    const failed = (share: number) => (s: { share: number }) => s.share >= share;
    expect(choosePlan(auto(), strong, film, 1, failed(first.share))).toMatchObject({ height: 1080, outFps: 48, overBudget: false });
    expect(choosePlan(auto(), strong, film, 1, failed(0))).toMatchObject({ height: 1080, outFps: 48, overBudget: true });
  });

  it("keeps the user's own rate when it fits, and falls back when it does not", () => {
    expect(choosePlan({ ...auto(), fgMode: "fixed", multiplier: 2 }, CARDS["4.6"], film).outFps).toBeCloseTo(47.95, 1);
    const heavy = choosePlan({ ...auto(), fgMode: "target", target: 240 }, { gen720: 60, gen1080: 27 }, film);
    expect(heavy.outFps).toBeLessThanOrEqual(60);
  });

  it("says so when even the lightest step is too much", () => {
    const slow = { gen720: 9, gen1080: 4 };
    expect(choosePlan(auto(), slow, film)).toMatchObject({ overBudget: true, height: 1080, outFps: 48 });
    expect(choosePlan({ ...auto(), allowSmaller: true }, slow, film)).toMatchObject({ overBudget: true, height: 540, outFps: 48 });
  });
});

/** Every plan the engine can come to: the one it starts with and all it can step to from there. */
function reachable(p: PlanInput, c: Calib, m: Media, factor: number, blocked: number): Plan[] {
  const out: Plan[] = [];
  let plan = choosePlan(p, c, m, factor, (s) => s.share >= blocked);
  for (;;) {
    out.push(plan);
    const next = plan.idle ? -1 : stepDown(plan, plan.share * 0.5);
    if (next < 0) return out;
    plan = planAt(plan.ladder, next, p, c, m, factor);
  }
}

describe("the video's own size", () => {
  const SIZES = [[640, 360], [720, 576], [1280, 720], [1440, 1080], [1920, 800], [1920, 1080], [1920, 1088], [2560, 1440], [3840, 1600], [3840, 2160], [4096, 2160], [7680, 4320]];
  const RATES = [23.976, 24, 25, 29.97, 30, 50, 59.94];
  const SCREENS = [50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240, 360];
  const SPEEDS = [0.5, 2, 4, 9, 20, 41.75, 60, 130, 300, 900, 3000];

  it("is the size of every plan, on any card, video and screen, until the user says otherwise", () => {
    let seen = 0;
    for (const [srcWidth, srcHeight] of SIZES)
      for (const gen1080 of SPEEDS)
        for (const srcFps of RATES)
          for (const refresh of SCREENS)
            for (const fgMode of ["auto", "fixed", "target"] as const)
              for (const [maxGpu, factor, blocked] of [[80, 1, Infinity], [50, FACTOR_MIN, Infinity], [95, FACTOR_MAX, 0.4]]) {
                const c = { gen720: gen1080 * 2.4, gen1080, gen1080Uhd: gen1080 * 0.85 };
                const sync = seen % 2 ? "audio" : "display";
                for (const p of reachable({ ...auto(maxGpu), fgMode, multiplier: 4 }, c, { srcWidth, srcHeight, srcFps, refresh, sync }, factor, blocked)) {
                  seen++;
                  const right = p.cols === srcWidth && p.rows === srcHeight && p.height === p.srcHeight && p.maxHeight === 0 && p.ladder.every((s) => s.rows === srcHeight && s.cols === srcWidth);
                  if (!right) expect.fail(`${srcWidth}x${srcHeight} became ${p.cols}x${p.rows} (${gen1080}/s, ${srcFps} on ${refresh})`);
                }
              }
    expect(seen).toBeGreaterThan(100_000);
  });

  it("is never passed when smaller sizes are allowed either, and comes first", () => {
    for (const [srcWidth, srcHeight] of SIZES)
      for (const procRes of ["auto", "1080", "720"] as const) {
        const { ladder } = choosePlan({ ...auto(), procRes, allowSmaller: true }, CARDS["4.6"], { srcWidth, srcHeight, srcFps: 24, refresh: 240 });
        expect(ladder.every((s) => s.rows <= srcHeight && s.cols <= srcWidth)).toBe(true);
        expect(ladder.map((s) => s.rows)).toEqual(ladder.map((s) => s.rows).sort((a, b) => b - a));
        if (procRes === "auto") expect(ladder[0]).toMatchObject({ cols: srcWidth, rows: srcHeight });
      }
  });

  it("goes down in rate alone, to twice the video's and no lower", () => {
    for (const srcFps of RATES)
      for (const refresh of SCREENS) {
        const plans = reachable(auto(95), { gen720: 7000, gen1080: 3000 }, { srcHeight: 1080, srcFps, refresh }, 1, Infinity);
        const last = plans.at(-1)!;
        if (srcFps * 2 <= refresh) expect(last.outFps / srcFps, `${srcFps} on ${refresh}`).toBeGreaterThan(1.99);
        if (srcFps * 2 <= refresh) expect(last.outFps / srcFps, `${srcFps} on ${refresh}`).toBeLessThan(2.01);
      }
  });
});

describe("the order of rates", () => {
  const rates = (srcFps: number, refresh: number, more: Partial<PlanInput> = {}) =>
    choosePlan({ ...auto(), ...more }, CARDS["4.6"], { srcHeight: 1080, srcFps, refresh }).ladder.map((s) => `${s.outFps} x${s.num}/${s.den}`);
  it("is whole multiples of the video, best first", () => {
    expect(rates(23.976, 240)).toEqual(["120 x5/1", "48 x2/1"]);
    expect(rates(24, 144)).toEqual(["72 x3/1", "48 x2/1"]);
    expect(rates(29.97, 240)).toEqual(["120 x4/1", "60 x2/1"]);
  });
  it("takes others where no whole one is even on the screen, and x2 out of step last", () => {
    expect(rates(24, 60)).toEqual(["60 x5/2", "48 x2/1"]);
    expect(rates(25, 240)).toEqual(["120 x24/5", "80 x16/5", "60 x12/5", "50 x2/1"]);
    expect(rates(50, 75)).toEqual(["75 x3/2"]);
  });
  it("starts with the user's own, and only goes down from there", () => {
    expect(rates(24, 240, { fgMode: "fixed", multiplier: 3 })).toEqual(["72 x3/1", "48 x2/1"]);
    expect(rates(24, 240, { fgMode: "target", target: 60 })).toEqual(["60 x5/2", "48 x2/1"]);
    expect(rates(24, 240, { fgMode: "fixed", multiplier: 2 })).toEqual(["48 x2/1"]);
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
  it("expects no more above 1080p than was measured there", () => {
    const c = CARDS["4.6"];
    expect(speedAt(c, 2560, 1440)).toBeLessThanOrEqual(c.gen1080 / 3);
    expect(speedAt(c, 3840, 2160)).toBeLessThanOrEqual(c.gen1080 / 11);
    expect(speedAt(c, 1280, 720)).toBeCloseTo(c.gen720, 5);
  });
  const size = (srcCols: number, srcRows: number, cols = srcCols, rows = srcRows) => ({ srcCols, srcRows, cols, rows });
  it("keeps the head start window inside mpv's limits and memory", () => {
    const pl = { outFps: 60, srcFps: 23.976, ...size(1920, 1080) };
    expect(filterSizes(1, 3, pl)).toEqual({ conc: 60, buffered: 1 });
    expect(filterSizes(2, 3, { ...pl, outFps: 120 }).conc).toBe(96);
    expect(filterSizes(0, 2, pl)).toEqual({ conc: 3, buffered: 10 });
    expect(filterSizes(1, 3, pl, 2).buffered).toBe(2);
    expect(filterSizes(1, 3, { ...pl, ...size(1280, 720) }).conc).toBe(60);
  });
  it("holds fewer frames the larger they are", () => {
    const at = (s: ReturnType<typeof size>, seconds = 1) => filterSizes(seconds, 3, { outFps: 48, srcFps: 24, ...s }).conc;
    expect([at(size(1920, 1080)), at(size(2560, 1440)), at(size(3840, 2160))]).toEqual([48, 27, 12]);
    expect(at(size(3840, 2160), 2) * 3840 * 2160).toBeLessThanOrEqual(at(size(1920, 1080), 2) * 1920 * 1080);
    expect(at(size(3840, 2160, 1920, 1080))).toBe(21);
  });
});

describe("ladder steps", () => {
  it("goes down one step that is at least 10 % lighter: a rate, or a size where that is allowed", () => {
    const fast = choosePlan(auto(), { gen720: 320, gen1080: 130 }, film);
    expect(fast.outFps).toBe(120);
    expect(fast.ladder[stepDown(fast)]).toMatchObject({ height: 1080, outFps: 48 });
    const allowed = choosePlan({ ...auto(), allowSmaller: true }, CARDS["4.6"], film);
    expect(allowed.outFps).toBe(48);
    expect(allowed.ladder[stepDown(allowed)]).toMatchObject({ height: 900, outFps: 48 });
  });
  it("ends at the bottom", () => {
    for (const input of [auto(), { ...auto(), allowSmaller: true }]) {
      const plan = choosePlan(input, CARDS["4.6"], film);
      const lightest = plan.ladder.reduce((b, s, i) => (s.share < plan.ladder[b].share ? i : b), 0);
      expect(stepDown(planAt(plan.ladder, lightest, input, CARDS["4.6"], film))).toBe(-1);
    }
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
    const c: Calib = { gen720: 270, gen1080: 112 };
    const first = choosePlan(auto(), c, film);
    expect(first.outFps).toBe(48);
    let f = 1;
    for (let i = 0; i < 4; i++) f = learn(f, factorFromUse(first, 25));
    expect(choosePlan(auto(), c, film, f)).toMatchObject({ height: 1080, outFps: 120 });
  });
});
