/**
 * Boost's planner: which size RIFE works at and which frame rate it makes.
 * Pure functions, so every rule can be tested with numbers from real cards.
 *
 * Speed is counted in GENERATED frames per second. RIFE hands the video's own
 * frames through untouched, so the same output rate can cost very different
 * amounts: 24 → 48 generates every second frame (24 a second), 24 → 60
 * generates four out of five (48 a second).
 *
 * A plan is chosen once per video. Steps are ordered by what the viewer sees
 * first: the highest processing size, then the highest output rate. The first
 * one whose share of RIFE's measured speed fits the user's GPU limit wins; the
 * rest of the list is the ladder the controller steps on.
 */

/** Generated frames per second, measured through the real playback chain. */
export type Calib = {
  gen720: number;
  gen1080: number;
  /** 1080p out of a 4K 10 bit source: its scaling included. */
  gen1080Uhd?: number;
  /** The fewest GPU threads that reach full speed. */
  threads?: number;
};

export type SyncMode = "display" | "audio";

export type Media = {
  srcHeight: number;
  /** 16:9 when missing. */
  srcWidth?: number;
  /** Frames the video needs per second of real time: playback speed included. */
  srcFps: number;
  refresh: number;
  /** "audio" on variable-refresh screens: whole multiples of the source. */
  sync?: SyncMode;
};

export type PlanInput = {
  procRes: "auto" | "1080" | "720";
  fgMode: "auto" | "fixed" | "target";
  multiplier: number;
  target: number;
  /** The user's limit for total GPU use, in percent. */
  maxGpu: number;
};

export type Step = {
  /** Size class: 1080 is anything that fits 1920×1080. */
  height: number;
  /** Rows RIFE really works on (a 2.40:1 film at 1080p has 800). */
  rows: number;
  outFps: number;
  /** Output frames per source frame, as RIFE takes it. */
  num: number;
  den: number;
  /** Share of RIFE's full speed this step needs (1 = all of it). */
  share: number;
};

export type Plan = Step & {
  /** Size class of the source. */
  srcHeight: number;
  srcFps: number;
  refresh: number;
  sync: SyncMode;
  /** Rows handed to the filter: 0 when the source is processed as it is. */
  maxHeight: number;
  /** Estimated total GPU use in percent. */
  gpu: number;
  /** Frames per second this card generates at 1080p, corrections included. */
  speed1080: number;
  /** Not even the lightest step fits the limit. */
  overBudget: boolean;
  /** The screen shows no more frames than the video has: nothing to make. */
  idle: boolean;
  /** Position in the ladder; 0 is the best this video can get. */
  index: number;
  ladder: Step[];
};

/** Share of the GPU left for decoding, the renderer and upscaling. What a PC
 *  really uses is learned on top of it (`factor`). */
export const BASE_LOAD = 10;
/** A filter reload is a visible hitch: only worth it for this much. */
export const MIN_GAIN = 0.1;
export const FACTOR_MIN = 0.7;
export const FACTOR_MAX = 1.15;
const LEVELS = [1080, 900, 720, 540];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const even = (v: number) => Math.round(v / 2) * 2;

/** Share of RIFE's measured speed the user's limit leaves for frame generation. */
export function margin(maxGpu: number): number {
  return clamp((maxGpu - BASE_LOAD) / 100, 0.3, 0.85);
}

/** The 16:9 height a picture belongs to: 1920×800 is a 1080p film. */
export function sizeClass(w: number, h: number): number {
  return Math.round(Math.max(h, (w * 9) / 16));
}

/** Frames per second RIFE generates on a picture of w × h pixels. ncnn's time
 *  goes with the pixel count up to 1080p and collapses above it (measured:
 *  1440p ≈ 1/3, 2160p ≈ 1/11 of the 1080p speed). */
export function speedAt(c: Calib, w: number, h: number): number {
  const rows = Math.sqrt((w * h * 9) / 16);
  const e = Math.log(c.gen720 / c.gen1080) / Math.log(1080 / 720);
  const k = Number.isFinite(e) && e > 1 && e < 4 ? e : 2;
  return c.gen1080 * Math.pow(1080 / rows, rows > 1080 ? 3.5 : k);
}

/** The simplest fraction within 0.15 % of a ratio. Fewer different positions
 *  between two source frames means more of the output is the source itself;
 *  mpv's display sync absorbs a difference this small. */
export function fraction(ratio: number): { num: number; den: number } {
  for (let den = 1; den <= 100; den++) {
    const num = Math.round(ratio * den);
    if (num > 0 && Math.abs(num / den - ratio) <= ratio * 0.0015) return { num, den };
  }
  return { num: Math.round(ratio * 100), den: 100 };
}

/** Output rates that every frame of is shown, for the same time each. */
export function evenRates(srcFps: number, refresh: number, sync: SyncMode): number[] {
  const out: number[] = [];
  if (sync === "audio") {
    // The screen follows the video: whole multiples of the source.
    for (let k = 5; k >= 2; k--) if (srcFps * k <= refresh + 0.5) out.push(srcFps * k);
    return out;
  }
  // Fixed refresh rate: whole divisors of it.
  for (let k = 1; k <= 12; k++) {
    const f = refresh / k;
    // 23.976 × 5 is 119.88: 120 on a 240 Hz screen has to count as ×5.
    if (f >= srcFps * 1.9 && f <= srcFps * 5.01) out.push(f);
  }
  if (out.length === 0 && refresh >= srcFps * 1.4) out.push(Math.min(refresh, srcFps * 5));
  return out;
}

/** The user's own rate, never above what the screen can show. */
function ownRate(p: PlanInput, srcFps: number, refresh: number): number | null {
  if (p.fgMode === "fixed") {
    for (let m = clamp(Math.round(p.multiplier), 2, 4); m >= 2; m--) if (srcFps * m <= refresh + 0.5) return srcFps * m;
    return null;
  }
  if (p.fgMode === "target") {
    const f = Math.min(Math.max(30, p.target), refresh);
    return f > srcFps * 1.05 ? f : null;
  }
  return null;
}

function source(m: Media) {
  const h = m.srcHeight > 0 ? m.srcHeight : 1080;
  const w = m.srcWidth && m.srcWidth > 0 ? m.srcWidth : (h * 16) / 9;
  return { w, h, cls: sizeClass(w, h), fps: m.srcFps > 1 ? m.srcFps : 23.976 };
}

/** Every step this video can run at, best first. */
export function ladder(p: PlanInput, c: Calib, m: Media): Step[] {
  const src = source(m);
  const top = Math.min(src.cls, p.procRes === "720" ? 720 : 1080);
  const levels = [...new Set([top, ...LEVELS.filter((h) => h < top)])];
  const step = (height: number, f: number): Step => {
    const k = Math.min(1, height / src.cls);
    const [w, rows] = k < 1 ? [even(src.w * k), even(src.h * k)] : [src.w, src.h];
    const { num, den } = fraction(f / src.fps);
    // Scaling the source down first costs something too; for 4K it is measured.
    const scaled = k === 1 ? 1 : src.cls > 1440 && c.gen1080Uhd ? Math.min(1, c.gen1080Uhd / c.gen1080) : 0.85;
    return { height, rows, outFps: round2(f), num, den, share: (f * (1 - 1 / num)) / (speedAt(c, w, rows) * scaled) };
  };
  const auto = evenRates(src.fps, m.refresh, m.sync ?? "display").sort((a, b) => b - a);
  const own = ownRate(p, src.fps, m.refresh);
  const steps = own != null ? levels.map((h) => step(h, own)) : [];
  for (const h of levels) {
    for (const f of auto) {
      if (!steps.some((s) => s.height === h && Math.abs(s.outFps - f) < 0.5)) steps.push(step(h, f));
    }
  }
  return steps;
}

/** The plan at one step of a ladder. */
export function planAt(steps: Step[], index: number, p: PlanInput, c: Calib, m: Media, factor = 1): Plan {
  const src = source(m);
  const s = steps[index] ?? { height: src.cls, rows: src.h, outFps: src.fps, num: 1, den: 1, share: 0 };
  return {
    ...s,
    srcHeight: src.cls,
    srcFps: src.fps,
    refresh: m.refresh,
    sync: m.sync ?? "display",
    maxHeight: s.rows < src.h ? s.rows : 0,
    gpu: Math.round(Math.min(100, BASE_LOAD + (s.share / factor) * 100)),
    speed1080: Math.round(c.gen1080 * factor),
    overBudget: steps.length > 0 && s.share / factor > margin(p.maxGpu),
    idle: steps.length === 0,
    index,
    ladder: steps,
  };
}

/** Pick the plan for a video. `factor` corrects the measured speed with what
 *  playback on this PC has shown so far; `blocked` steps failed recently. */
export function choosePlan(
  p: PlanInput,
  c: Calib,
  m: Media,
  factor = 1,
  blocked: (s: Step) => boolean = () => false,
): Plan {
  const steps = ladder(p, c, m);
  const room = margin(p.maxGpu) * factor;
  let index = steps.findIndex((s) => s.share <= room && !blocked(s));
  if (index < 0) index = steps.reduce((best, s, i) => (s.share < steps[best].share ? i : best), 0);
  return planAt(steps, index, p, c, m, factor);
}

/** The next step down: worth a filter reload and within `fits`, the share the
 *  card was seen to manage. The lightest one if none is; -1 at the bottom. */
export function stepDown(plan: Plan, fits = plan.share): number {
  const most = Math.min(fits, plan.share * (1 - MIN_GAIN));
  const next = plan.ladder.findIndex((s, i) => i > plan.index && s.share <= most);
  if (next >= 0) return next;
  const lightest = plan.ladder.reduce((a, s, i) => (s.share < plan.ladder[a].share ? i : a), plan.index);
  return plan.ladder[lightest]?.share <= plan.share * (1 - MIN_GAIN) ? lightest : -1;
}

/** The speed correction that measured GPU use speaks for: how much of the
 *  card the plan was expected to take against what it took. */
export function factorFromUse(plan: Plan, use: number): number {
  return plan.share / Math.max(0.05, (use - BASE_LOAD) / 100);
}

/** Move the stored speed correction towards what was just observed. */
export function learn(factor: number, observed: number, weight = 0.5): number {
  if (!Number.isFinite(observed) || observed <= 0) return factor;
  return clamp(factor + (clamp(observed, FACTOR_MIN, FACTOR_MAX) - factor) * weight, FACTOR_MIN, FACTOR_MAX);
}

/** mpv's vapoursynth filter sizes. mpv asks for `concurrent-frames` output
 *  frames ahead of the picture and holds the finished ones until they are
 *  shown: that window is the head start (99 at most). Its input buffer is
 *  `buffered-frames` × `concurrent-frames` decoded frames, so with a long
 *  window `buffered-frames` has to shrink: 10 × 48 would hold ~480 source
 *  frames (gigabytes at 1440p) and stall the PC. */
export function filterSizes(
  seconds: number,
  threads: number,
  plan: Pick<Plan, "outFps" | "srcFps">,
  grow = 1,
): { conc: number; buffered: number } {
  const least = Math.min(6, threads + 1);
  const sec = clamp(seconds, 0, 2);
  if (!sec) return { conc: least, buffered: 10 * grow };
  const conc = Math.max(least, Math.min(96, Math.ceil(plan.outFps * sec)));
  // Source frames the window reaches into, plus RIFE's neighbours, scene
  // detection (two frames past RIFE's pair) and requests out of order.
  const input = (Math.ceil(plan.srcFps * sec) + 20) * grow;
  return { conc, buffered: Math.max(1, Math.ceil(input / conc)) };
}
