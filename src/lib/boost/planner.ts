/**
 * Boost's planner: which size RIFE works at and which frame rate it makes.
 * Pure functions, so every rule can be tested with numbers from real cards.
 *
 * Speed is counted in GENERATED frames per second. RIFE hands the video's own
 * frames through untouched, so the same output rate can cost very different
 * amounts: 24 → 48 generates every second frame (24 a second), 24 → 60
 * generates four out of five (48 a second).
 *
 * RIFE works at the video's own size. All that is lowered for a slow card is the
 * output rate, down to ×2; a smaller size needs the user's word (`procRes`,
 * `allowSmaller`). A plan is chosen once per video. Steps are ordered by what
 * the viewer sees first: the highest size, then the best rate. The first one
 * whose share of RIFE's measured speed fits the user's GPU limit wins; the rest
 * of the list is the ladder the controller steps on.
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
  /** auto = the video's own size; a number is the most the user wants. */
  procRes: "auto" | "1080" | "720";
  /** The user lets new frames be made smaller when the card needs it. */
  allowSmaller: boolean;
  fgMode: "auto" | "fixed" | "target";
  multiplier: number;
  target: number;
  /** The user's limit for total GPU use, in percent. */
  maxGpu: number;
};

export type Step = {
  /** Size class: 1080 is anything that fits 1920×1080. */
  height: number;
  /** The picture RIFE really works on (a 2.40:1 film at 1080p has 800 rows). */
  cols: number;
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
  /** Its real size. */
  srcCols: number;
  srcRows: number;
  srcFps: number;
  refresh: number;
  sync: SyncMode;
  /** Rows handed to the filter: 0 when the source is processed as it is. */
  maxHeight: number;
  /** Estimated total GPU use in percent. */
  gpu: number;
  /** Frames per second this card generates at 1080p, corrections included. */
  speed1080: number;
  /** Not even the lightest step fits the limit, or it failed here lately. */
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
/** The lightest step may be this much over the limit: what it takes is an
 *  estimate, and the other choice is a film without any new frames. */
const TIGHT = 1.1;
/** But never this much of all the card can do. */
const NEARLY_ALL = 0.9;
/** A filter reload is a visible hitch: only worth it for this much. */
export const MIN_GAIN = 0.1;
export const FACTOR_MIN = 0.7;
export const FACTOR_MAX = 1.15;
/** Sizes below the video's own, for users who allowed them. */
const LEVELS = [1440, 1080, 900, 720, 540];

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

/** How steeply it gets slower above 1080p, where ncnn collapses. Measured:
 *  1440p ≈ 1/3 and 2160p ≈ 1/11 of the 1080p speed; this stays under both. */
const ABOVE_1080 = 3.85;

/** Frames per second RIFE generates on a picture of w × h pixels. */
export function speedAt(c: Calib, w: number, h: number): number {
  const rows = Math.sqrt((w * h * 9) / 16);
  const e = Math.log(c.gen720 / c.gen1080) / Math.log(1080 / 720);
  const k = Number.isFinite(e) && e > 1 && e < 4 ? e : 2;
  return c.gen1080 * Math.pow(1080 / rows, rows > 1080 ? ABOVE_1080 : k);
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
  const w = m.srcWidth && m.srcWidth > 0 ? m.srcWidth : Math.round((h * 16) / 9);
  return { w, h, cls: sizeClass(w, h), fps: m.srcFps > 1 ? m.srcFps : 23.976 };
}

/** The rates worth trying, best first. Whole multiples of the source show each
 *  of its frames, so they come first. Where none of them is even on the screen
 *  (24 on 60 Hz) others stand in, and ×2 out of step with it comes last. */
function rates(p: PlanInput, srcFps: number, refresh: number, sync: SyncMode): number[] {
  const steady = evenRates(srcFps, refresh, sync).sort((a, b) => b - a);
  const whole = steady.filter((f) => fraction(f / srcFps).den === 1);
  const twice = srcFps * 2;
  const fitsTwice = twice <= refresh + 0.5;
  const others = steady.filter((f) => !whole.includes(f) && f < Math.min(...whole) && (f > twice || !fitsTwice));
  const list = [...whole, ...others];
  if (fitsTwice && !list.some((f) => f <= twice * 1.01)) list.push(twice);
  const own = ownRate(p, srcFps, refresh);
  return own == null ? list : [own, ...list.filter((f) => f < own - 0.5)];
}

/** Every step this video can run at, best first. */
export function ladder(p: PlanInput, c: Calib, m: Media): Step[] {
  const src = source(m);
  const most = p.procRes === "auto" ? Infinity : Number(p.procRes);
  // 1088 rows are 1080p with the encoder's padding.
  const top = src.cls <= most * 1.02 ? src.cls : most;
  const levels = [top, ...(p.allowSmaller ? LEVELS.filter((h) => h <= top * 0.9) : [])];
  const step = (height: number, f: number): Step => {
    const k = height / src.cls;
    const rows = k < 1 ? even(src.h * k) : src.h;
    const cols = k < 1 ? even((src.w * rows) / src.h) : src.w;
    const { num, den } = fraction(f / src.fps);
    // Scaling there and back costs something too; for 4K it is measured.
    const scaled = k === 1 ? 1 : src.cls > 1440 && c.gen1080Uhd ? Math.min(1, c.gen1080Uhd / c.gen1080) : 0.85;
    return { height, cols, rows, outFps: round2(f), num, den, share: (f * (1 - 1 / num)) / (speedAt(c, cols, rows) * scaled) };
  };
  const all = rates(p, src.fps, m.refresh, m.sync ?? "display");
  return levels.flatMap((h) => all.map((f) => step(h, f)));
}

/** The plan at one step of a ladder. */
export function planAt(steps: Step[], index: number, p: PlanInput, c: Calib, m: Media, factor = 1): Plan {
  const src = source(m);
  const s = steps[index] ?? { height: src.cls, cols: src.w, rows: src.h, outFps: src.fps, num: 1, den: 1, share: 0 };
  return {
    ...s,
    srcHeight: src.cls,
    srcCols: src.w,
    srcRows: src.h,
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
  const index = steps.findIndex((s) => s.share <= room && !blocked(s));
  if (index >= 0 || steps.length === 0) return planAt(steps, Math.max(0, index), p, c, m, factor);
  const lightest = steps.reduce((best, s, i) => (s.share < steps[best].share ? i : best), 0);
  const { share } = steps[lightest];
  const tight = share <= room * TIGHT && share <= NEARLY_ALL * factor && !blocked(steps[lightest]);
  return { ...planAt(steps, lightest, p, c, m, factor), overBudget: !tight };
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

/** Bytes a second of head start holds for each pixel of a 1080p picture: the
 *  video's frames and the finished ones (3 at 10 bit) and what RIFE reads (12). */
const held = (p: Pick<Plan, "outFps" | "srcFps">, src: number, work: number) =>
  (p.srcFps + p.outFps) * src * 3 + p.srcFps * work * 12;
const FULL_HD = 1920 * 1080;

/** mpv's vapoursynth filter sizes. mpv asks for `concurrent-frames` output
 *  frames ahead of the picture and holds the finished ones until they are
 *  shown: that window is the head start (99 at most). Its input buffer is
 *  `buffered-frames` × `concurrent-frames` decoded frames, so with a long
 *  window `buffered-frames` has to shrink: 10 × 48 would hold ~480 source
 *  frames (gigabytes at 1440p) and stall the PC.
 *
 *  Above 1080p the window is shorter by as much as its frames are larger: a
 *  second of 4K would hold 5 GB, a quarter of one 2 GB. */
export function filterSizes(
  seconds: number,
  threads: number,
  plan: Pick<Plan, "outFps" | "srcFps" | "srcCols" | "srcRows" | "cols" | "rows">,
  grow = 1,
): { conc: number; buffered: number } {
  const least = Math.min(6, threads + 1);
  const need = held(plan, plan.srcCols * plan.srcRows, plan.cols * plan.rows);
  const sec = clamp(seconds, 0, 2) * Math.min(1, held(plan, FULL_HD, FULL_HD) / need);
  if (!sec) return { conc: least, buffered: 10 * grow };
  const conc = Math.max(least, Math.min(96, Math.ceil(plan.outFps * sec)));
  // Source frames the window reaches into, plus RIFE's neighbours, scene
  // detection (two frames past RIFE's pair) and requests out of order.
  const input = (Math.ceil(plan.srcFps * sec) + 20) * grow;
  return { conc, buffered: Math.max(1, Math.ceil(input / conc)) };
}
