/**
 * Boost's controller: watches one plan while it plays and says when to leave
 * it. Built to do nothing: a single high GPU reading, a dropped frame or a
 * network stall never moves it, because every change reloads the filter and
 * that is a hitch the viewer sees.
 *
 * Down, one step, for one of:
 *   - overload: RIFE delivers under 95 % of the frames needed for 8 seconds in
 *     a row while the GPU is busy (median ≥ 90 %), or for 20 seconds whatever
 *     the GPU says;
 *   - ceiling: the median GPU use stays more than 5 points over the limit.
 * Up only where the viewer cannot notice (a new file, or a pause or seek after
 * 10 steady minutes) and only with 15 points of GPU to spare.
 * Never two changes within 3 minutes.
 */

export const LOW_RATIO = 0.95;
export const LOW_SECONDS = 8;
export const LOW_SECONDS_ANY = 20;
export const BUSY_GPU = 90;
export const CEILING_POINTS = 5;
export const HEADROOM_POINTS = 15;
export const GPU_WINDOW_SECONDS = 30;
export const CHANGE_GAP_SECONDS = 180;
export const STEADY_SECONDS = 600;
/** After a (re)load the head start is still filling: nothing to judge yet. */
export const SETTLE_SECONDS = 15;

export type Sample = {
  /** Seconds on any steady clock. */
  t: number;
  /** Total GPU use in percent, null when it can't be read. */
  gpu: number | null;
  /** Frames RIFE delivered / frames needed (see `pace`), null when unknown. */
  ratio: number | null;
  /** False while paused, seeking, buffering or settling after a change. */
  valid: boolean;
};

export type Controller = {
  changedAt: number;
  steadySince: number | null;
  lowSince: number | null;
  lowRatios: number[];
  gpu: Array<{ t: number; v: number }>;
};

export type Verdict = { action: "hold" } | { action: "down"; reason: "overload" | "ceiling"; ratio: number; gpu: number | null };

export function newController(): Controller {
  return { changedAt: Number.NEGATIVE_INFINITY, steadySince: null, lowSince: null, lowRatios: [], gpu: [] };
}

export function median(v: number[]): number | null {
  if (v.length === 0) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Median GPU use over the window, null until it is worth trusting. */
export function gpuMedian(c: Controller, minSamples = 10): number | null {
  return c.gpu.length >= minSamples ? median(c.gpu.map((x) => x.v)) : null;
}

const HOLD: Verdict = { action: "hold" };

/** Feed one reading. Changes `c`; the caller acts on the verdict. */
export function observe(c: Controller, s: Sample, limit: number): Verdict {
  if (!s.valid) {
    c.lowSince = null;
    c.lowRatios = [];
    return HOLD;
  }
  c.steadySince ??= s.t;
  if (s.gpu != null) c.gpu.push({ t: s.t, v: s.gpu });
  while (c.gpu.length && s.t - c.gpu[0].t > GPU_WINDOW_SECONDS) c.gpu.shift();

  if (s.ratio != null && s.ratio < LOW_RATIO) {
    c.lowSince ??= s.t;
    c.lowRatios.push(s.ratio);
  } else if (s.ratio != null) {
    c.lowSince = null;
    c.lowRatios = [];
  }
  if (s.t - c.changedAt < CHANGE_GAP_SECONDS) return HOLD;

  const use = gpuMedian(c, GPU_WINDOW_SECONDS * 0.8);
  if (c.lowSince != null) {
    const low = s.t - c.lowSince;
    const busy = gpuMedian(c, 5);
    if ((low >= LOW_SECONDS && busy != null && busy >= BUSY_GPU) || low >= LOW_SECONDS_ANY) {
      return { action: "down", reason: "overload", ratio: median(c.lowRatios) ?? 1, gpu: busy };
    }
  }
  if (use != null && use > limit + CEILING_POINTS) return { action: "down", reason: "ceiling", ratio: s.ratio ?? 1, gpu: use };
  return HOLD;
}

/** May the plan go up at this moment (a new file, or a pause or seek)? */
export function mayRaise(c: Controller, t: number, limit: number, newFile: boolean): boolean {
  if (t - c.changedAt < CHANGE_GAP_SECONDS) return false;
  const use = gpuMedian(c);
  if (use == null || use > limit - HEADROOM_POINTS) return false;
  return newFile || (c.steadySince != null && t - c.steadySince >= STEADY_SECONDS);
}

/** The filter was reloaded with another plan: judge the new one from scratch. */
export function changed(c: Controller, t: number) {
  c.changedAt = t;
  c.steadySince = null;
  c.lowSince = null;
  c.lowRatios = [];
  c.gpu = [];
}

/**
 * How well RIFE keeps up, from the picture's own clock: when the filter
 * delivers too few frames, `time-pos` runs slower than real time by exactly
 * that share. (mpv's `estimated-vf-fps` cannot tell: it comes from the frames'
 * timestamps and reads 60 however slowly they arrive.)
 */
export type Pace = Array<{ t: number; pos: number }>;
const PACE_SECONDS = 4;

/** Add a reading; `jumped` is true when the position moved by a seek. */
export function pace(p: Pace, t: number, pos: number, speed: number): { ratio: number | null; jumped: boolean } {
  const last = p[p.length - 1];
  if (last) {
    const moved = pos - last.pos;
    if (moved < -0.2 || moved > (t - last.t) * speed + 1.5) {
      p.length = 0;
      p.push({ t, pos });
      return { ratio: null, jumped: true };
    }
  }
  p.push({ t, pos });
  while (p.length > 2 && t - p[1].t >= PACE_SECONDS) p.shift();
  const span = t - p[0].t;
  if (span < PACE_SECONDS * 0.75 || !(speed > 0)) return { ratio: null, jumped: false };
  return { ratio: (pos - p[0].pos) / (span * speed), jumped: false };
}
