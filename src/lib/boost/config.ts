export type BoostModel = "4.6" | "4.22-lite" | "4.25-lite" | "4.26";

/** Highest size of the new frames. auto = the video's own, whatever it is. */
export type BoostProcRes = "auto" | "1080" | "720";

/** auto = smoothest rate that fits the GPU limit and matches the screen. */
export type BoostOutMode = "auto" | "fixed" | "target";

/** How mpv keeps picture and sound together. auto = by the screen. */
export type BoostSync = "auto" | "display" | "audio";

export type BoostProfile = {
  frameGeneration: "Off" | "RIFE" | "Smooth";
  fgMode: BoostOutMode;
  multiplier: number;
  target: number;
  model: BoostModel;
  flowScale: number;
  sceneDetect: boolean;
  gpuId: number;
  /** 0 = the fewest that reach full speed, found by the measurement. */
  gpuThreads: number;
  procRes: BoostProcRes;
  /** New frames may be made smaller when the card can't make them at that size. */
  allowSmaller: boolean;
  /** Upper limit for total GPU use, in percent. */
  maxGpu: number;
  /** Seconds of video RIFE works ahead of the picture on screen (0 = only
   *  the few frames mpv needs next). A head start soaks up heavy scenes. */
  lookahead: number;
  sync: BoostSync;
  scalingType: "Off" | "FSR" | "NIS" | "CAS";
  sharpness: number;
};

export type BoostConfig = {
  /** Stay on for the next episodes until switched off. */
  remember: boolean;
  profile: BoostProfile;
  v?: number;
};

export const CONFIG_VERSION = 4;

export const DEFAULT_BOOST_PROFILE: BoostProfile = {
  frameGeneration: "RIFE",
  fgMode: "auto",
  multiplier: 2,
  target: 60,
  model: "4.6",
  flowScale: 100,
  sceneDetect: true,
  gpuId: -1,
  gpuThreads: 0,
  procRes: "auto",
  allowSmaller: false,
  maxGpu: 80,
  lookahead: 1,
  sync: "auto",
  scalingType: "FSR",
  sharpness: 9,
};

export const DEFAULT_BOOST_CONFIG: BoostConfig = {
  remember: true,
  profile: DEFAULT_BOOST_PROFILE,
  v: CONFIG_VERSION,
};

export const BOOST_MODELS: Array<{ id: BoostModel; label: string; note: string }> = [
  { id: "4.6", label: "RIFE 4.6", note: "Fastest" },
  { id: "4.22-lite", label: "RIFE 4.22 Lite", note: "Fast" },
  { id: "4.25-lite", label: "RIFE 4.25 Lite", note: "Balanced" },
  { id: "4.26", label: "RIFE 4.26", note: "Best quality" },
];

/** Bring settings saved by any earlier version up to date. */
export function readConfig(raw: string | null): BoostConfig {
  if (!raw) return DEFAULT_BOOST_CONFIG;
  let saved: Partial<BoostConfig>;
  try {
    saved = JSON.parse(raw) as Partial<BoostConfig>;
  } catch {
    return DEFAULT_BOOST_CONFIG;
  }
  if (!saved || typeof saved !== "object") return DEFAULT_BOOST_CONFIG;
  const old = (saved.profile ?? {}) as Record<string, unknown>;
  const p = { ...DEFAULT_BOOST_PROFILE, ...(saved.profile ?? {}) } as BoostProfile;
  const v = saved.v ?? 1;
  if (v < 2) {
    // "adaptive" was split into auto / target.
    if (old.fgMode === "adaptive") p.fgMode = Number(old.target ?? 0) > 0 ? "target" : "auto";
    else if (old.fgMode === "fixed") p.fgMode = "auto";
  }
  // Up to v2 the default was a number (2, then 3); now it is measured.
  if (v < 3 && Number(old.gpuThreads ?? 3) <= 3) p.gpuThreads = 0;
  // Up to v3 a smaller size was how Boost got on with a slow card. Everyone
  // starts at the video's own size once; what is chosen after that stays.
  if (v < 4 || !["auto", "1080", "720"].includes(p.procRes)) p.procRes = "auto";
  p.allowSmaller = v >= 4 && p.allowSmaller === true;
  if (!["auto", "fixed", "target"].includes(p.fgMode)) p.fgMode = "auto";
  if (!["auto", "display", "audio"].includes(p.sync)) p.sync = "auto";
  return { ...DEFAULT_BOOST_CONFIG, ...saved, v: CONFIG_VERSION, profile: p };
}
