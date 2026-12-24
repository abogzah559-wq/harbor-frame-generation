import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useSyncExternalStore } from "react";
import { isWindowsDesktop } from "@/lib/platform";
import { t } from "@/lib/i18n";
import { applyRtxHdr } from "@/lib/player/rtx-hdr";
import {
  BOOST_MODELS,
  CONFIG_VERSION,
  DEFAULT_BOOST_CONFIG,
  readConfig,
  type BoostConfig,
  type BoostModel,
  type BoostProfile,
  type BoostSync,
} from "./config";
import { changed, gpuMedian, mayRaise, median, newController, observe, pace, SETTLE_SECONDS, type Pace } from "./controller";
import { causeOf, explainFailure } from "./failure";
import { factorOf, failedSteps, forget, isVariable, markFailed, markVariable, setFactor } from "./learned";
import {
  choosePlan,
  factorFromUse,
  filterSizes,
  learn,
  planAt,
  stepDown,
  BASE_LOAD,
  FACTOR_MIN,
  MIN_GAIN,
  type Calib,
  type Media,
  type Plan,
  type SyncMode,
} from "./planner";
import { guardPosition, mpvCmd, mpvGet, mpvNum, mpvSet, notePos, quietFor, readPos, samePath } from "./player";
import {
  describePlan,
  describeSize,
  LINE_PROPS,
  openBoostLog,
  report,
  reportCalibration,
  reportLine,
  reportSettings,
  reportSystem,
  type Props,
  type Screen,
} from "./report";

/**
 * Harbor Boost — frame generation (RIFE through VapourSynth inside mpv) and
 * GPU upscaling (FSR / NIS / CAS shaders), toggled from the player bar.
 *
 *   planner.ts     which rate a video gets, at its own size: chosen once, from
 *                  the speed measured on this PC (boost_calibrate, ~10 s, once)
 *   controller.ts  when to leave that plan: almost never
 *   learned.ts     what playback taught about the measured speed
 *   report.ts      boost-log.txt
 *   this file      applies it all to mpv and holds the state the UI shows
 */

export { BOOST_MODELS, DEFAULT_BOOST_CONFIG, openBoostLog };
export type { BoostConfig, BoostModel, BoostProfile, BoostSync };
export type BoostPlan = Plan;

export type BoostStatus = {
  supported: boolean;
  runtime: boolean;
  rife: boolean;
  models: string[];
  shaders: boolean;
  primed: boolean | null;
  primeError: string | null;
};

/** How long Boost's own messages stay on the picture. */
export const NOTE_MS = 3000;

export type BoostProgress = { step: string; done: number; total: number };

/** The card can't make frames for this video at its size, and nothing smaller
 *  is used without the viewer's word. The video plays without them meanwhile. */
export type TooHeavy = {
  /** Set when the viewer chose a smaller size and even that is too much. */
  height: number | null;
  /** GPU use the lightest rate would take, and the viewer's limit, in percent. */
  gpu: number;
  limit: number;
  /** Set when it is only the playback speed that makes it too much. */
  speed: number | null;
  /** Still waiting for the viewer's choice. */
  ask: boolean;
};

type State = {
  config: BoostConfig;
  on: boolean;
  busy: boolean;
  calibrating: boolean;
  progress: BoostProgress | null;
  error: string | null;
  /** Neutral, non-error message (e.g. "Boost makes fewer frames now"). */
  notice: string | null;
  plan: Plan | null;
  tooHeavy: TooHeavy | null;
  /** RIFE could not run here; the light "Smooth" mode took over. */
  fallback: boolean;
  /** Measured GPU use in percent (median of the last seconds), null if unknown. */
  gpuNow: number | null;
};

const STORAGE_KEY = "harbor.boost.v1";
const ON_KEY = "harbor.boost.on";

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* stays for this session */
  }
}

/** What was chosen last, in this window or in the one over an HDR picture. */
function choices(): Pick<State, "config" | "on"> {
  const config = readConfig(stored(STORAGE_KEY));
  return { config, on: config.remember && stored(ON_KEY) === "1" };
}

let state: State = {
  ...choices(),
  busy: false,
  calibrating: false,
  progress: null,
  error: null,
  notice: null,
  plan: null,
  tooHeavy: null,
  fallback: false,
  gpuNow: null,
};
const listeners = new Set<() => void>();

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useBoost(): State {
  return useSyncExternalStore(subscribe, () => state);
}

export function boostSupported(): boolean {
  return isWindowsDesktop();
}

const errText = (e: unknown) => (typeof e === "string" ? e : e instanceof Error ? e.message : String(e));
const persistOn = (on: boolean) => store(ON_KEY, on ? "1" : "0");
const seconds = () => performance.now() / 1000;

export function boostStatus(): Promise<BoostStatus> {
  return invoke<BoostStatus>("boost_status");
}

// ---------------------------------------------------------------------------
// Host (player) settings we must restore when switching off
// ---------------------------------------------------------------------------

type Host = { hwdec: "auto" | "on" | "off"; motionInterp: boolean; rtxHdr?: boolean };
let host: Host = { hwdec: "auto", motionInterp: false };

export function boostSetHost(h: Host) {
  host = h;
}

/** Only touch hwdec when the user's mode can't feed VapourSynth (avoids a decoder reinit). */
async function hwdecForFilter(on: boolean) {
  if (host.hwdec === "on") await mpvSet("hwdec", on ? "auto-copy" : "yes").catch(() => {});
}

// ---------------------------------------------------------------------------
// Measured speed
// ---------------------------------------------------------------------------

const calibs = new Map<string, Calib>();
let calibrating: { key: string; done: Promise<Calib> } | null = null;
/** Grows when a player opens or closes: work begun for another one stops. */
let life = 0;
const GONE = new Error("the player closed");

const calibArgs = (p: BoostProfile) => ({ model: p.model, gpuId: p.gpuId, threads: p.gpuThreads, flowScale: p.flowScale });
const profileKey = (p: BoostProfile) => [p.model, p.gpuId, p.gpuThreads, p.flowScale < 75 ? "half" : "full"].join("|");
const calibKey = (p: BoostProfile) => profileKey(p) + (screen?.battery ? "|battery" : "");
/** What was learned belongs to this card, driver and power source as well. */
const learnedKey = (p: BoostProfile, c: Calib) => `${profileKey(p)}|${(c as { gpu?: string }).gpu ?? ""}`;

async function calibrate(p: BoostProfile, force = false): Promise<Calib> {
  const key = calibKey(p);
  const hit = calibs.get(key);
  if (hit && !force) return hit;
  while (calibrating) {
    if (calibrating.key === key) return calibrating.done;
    await calibrating.done.catch(() => {});
  }
  const done = (async () => {
    const args = calibArgs(p);
    const cached = force ? null : await invoke<Calib | null>("boost_calibration_cached", args).catch(() => null);
    if (cached && cached.gen1080 > 0) {
      calibs.set(key, cached);
      reportCalibration(key, cached);
      return cached;
    }
    // Measure on an idle GPU: drop our filter and pause for the few seconds
    // it takes, otherwise a running RIFE cuts the result to a third.
    setState({ calibrating: true });
    const mine = life;
    const wasPaused = (await mpvGet("pause")) === "yes";
    try {
      await removeFilter();
      if (!wasPaused) await mpvSet("pause", true).catch(() => {});
      const c = await invoke<Calib>("boost_calibrate", { ...args, force: true });
      console.warn("[boost] calibration", { key, ...c });
      reportCalibration(key, c);
      calibs.set(key, c);
      forget(learnedKey(p, c));
      return c;
    } finally {
      if (!wasPaused && mine === life) await mpvSet("pause", false).catch(() => {});
      setState({ calibrating: false });
    }
  })().finally(() => {
    calibrating = null;
  });
  calibrating = { key, done };
  return done;
}

/** Measure this GPU again (e.g. after a driver or graphics card change). */
export async function boostRecalibrate(): Promise<void> {
  // In the place of a sync, so that none puts the filter back meanwhile.
  while (syncing) await syncing;
  syncing = (async () => {
    try {
      await calibrate(state.config.profile, true);
      video = null;
      without.clear();
      failures = 0;
      retryRife();
    } catch (e) {
      failRife(errText(e));
    }
  })().finally(() => {
    syncing = null;
  });
  await syncing;
  if (state.on) await runSync();
}

// ---------------------------------------------------------------------------
// The plan for the video that is playing
// ---------------------------------------------------------------------------

type Video = {
  /** Kept in memory only; it is never written to a log. */
  path: string;
  settings: string;
  media: Media;
  calib: Calib;
  plan: Plan;
  /** The rate setting in effect for this plan. */
  sync: SyncMode;
  /** Playback speed it was planned for. */
  speed: number;
  battery: boolean;
};
let video: Video | null = null;
/** The file playing now, known before it has a plan. */
let playing = "";
let watch = newController();
let appliedAt = Number.NEGATIVE_INFINITY;
let screen: Screen | null = null;

const settingsOf = (p: BoostProfile) =>
  JSON.stringify([profileKey(p), p.fgMode, p.multiplier, p.target, p.procRes, p.allowSmaller, p.maxGpu, p.sync]);

const REFRESH_RATES = [50, 60, 75, 90, 100, 120, 144, 155, 160, 165, 170, 175, 180, 200, 240, 280, 300, 360, 480];

/** The screen the player is on. mpv's own figure is finer (59.94 for 59), but
 *  after a move between screens it can still be the old one's. */
async function readRefresh(): Promise<number> {
  screen = (await invoke<Screen | null>("boost_screen").catch(() => null)) ?? screen;
  let hz = await mpvNum("display-fps");
  if (!(hz > 20)) hz = await mpvNum("estimated-display-fps");
  if (screen && screen.hz > 20 && !(Math.abs(hz - screen.hz) / screen.hz < 0.03)) hz = screen.hz;
  if (!(hz > 20)) return 60;
  const near = REFRESH_RATES.reduce((a, b) => (Math.abs(b - hz) < Math.abs(a - hz) ? b : a));
  return Math.abs(near - hz) / near < 0.03 ? near : Math.round(hz);
}

function syncFor(p: BoostProfile): SyncMode {
  if (p.sync !== "auto") return p.sync;
  return screen && isVariable(screen.id) ? "audio" : "display";
}

let newSpeed = { speed: 1, at: 0 };

/** The speed to plan for. A new plan reloads the filter, so a changed speed
 *  counts only once it has held for some seconds. */
function heldSpeed(now: number): number {
  const speed = now > 0 ? now : 1;
  if (!video) return speed;
  if (newSpeed.speed !== speed) newSpeed = { speed, at: seconds() };
  return seconds() - newSpeed.at >= SPEED_HOLD_SECONDS ? speed : video.speed;
}

async function readMedia(p: BoostProfile): Promise<(Media & { speed: number }) | null> {
  const [srcHeight, srcWidth, fps, rate, refresh] = await Promise.all([
    mpvNum("height"),
    mpvNum("width"),
    mpvNum("container-fps"),
    mpvNum("speed"),
    readRefresh(),
  ]);
  if (!(srcHeight > 0)) return null;
  const speed = heldSpeed(rate);
  return {
    srcHeight,
    srcWidth: srcWidth > 0 ? srcWidth : undefined,
    srcFps: Math.round((fps > 1 ? fps : 23.976) * speed * 1000) / 1000,
    refresh,
    sync: syncFor(p),
    speed,
  };
}

/** Why the next plan is made, when it is not for what changed around it. */
let planWhy = "";

/** The current video's plan. Chosen once; made again only for another video,
 *  other settings or another screen. */
async function planVideo(p: BoostProfile): Promise<Video | null> {
  const path = await mpvGet("path");
  if (path !== playing) setTooHeavy(null);
  const media = await readMedia(p);
  if (!media || !path) return null;
  playing = path;
  const settings = settingsOf(p);
  const before = video;
  const sameFile = before?.path === path && before.media.srcHeight === media.srcHeight;
  if (before && sameFile && before.settings === settings && before.speed === media.speed && before.media.refresh === media.refresh) return before;

  const mine = life;
  const c = await calibrate(p);
  if (mine !== life) throw GONE;
  const key = learnedKey(p, c);
  if (!sameFile) keepWhatUseShowed();
  const plan = choosePlan(p, c, media, factorOf(key), failedSteps(key, p.maxGpu));
  const why = planWhy ? planWhy : !before ? "first video" : !sameFile ? "new video" : before.settings !== settings ? "settings changed" : before.speed !== media.speed ? "speed changed" : "screen changed";
  planWhy = "";
  watch = newController();
  video = { path, settings, media, calib: c, plan, sync: media.sync ?? "display", speed: media.speed, battery: !!screen?.battery };
  const codec = await mpvGet("video-codec-name");
  const hdr = await mpvGet("video-params/gamma");
  report("video", `${media.srcWidth ?? "?"}x${media.srcHeight} ${media.srcFps} fps${media.speed === 1 ? "" : ` (speed x${media.speed})`} ${codec} ${hdr} on ${media.refresh} Hz ${media.sync}${screen?.hdr ? " HDR" : ""}${screen?.battery ? ", on battery" : ""}`);
  report("plan", `${describePlan(plan)} | why: ${why}, correction ${factorOf(key).toFixed(2)}, limit ${p.maxGpu}%`);
  setState({ plan });
  return video;
}

function learnFromUse(key: string, plan: Plan) {
  const use = gpuMedian(watch);
  if (use == null || plan.idle) return;
  const next = learn(factorOf(key), factorFromUse(plan, use));
  report("learn", `GPU ${Math.round(use)}% where ${plan.gpu}% was expected: correction ${factorOf(key).toFixed(2)} -> ${next.toFixed(2)}`);
  setFactor(key, next);
}

/** A video ends: if it left room on the card, the next one may use it. */
function keepWhatUseShowed() {
  const p = state.config.profile;
  if (video && video.settings === settingsOf(p) && mayRaise(watch, seconds(), p.maxGpu, true)) {
    learnFromUse(learnedKey(p, video.calib), video.plan);
  }
}

/** Move this video to another step of its ladder. */
async function changeTo(index: number, why: string) {
  if (!video) return;
  const p = state.config.profile;
  const key = learnedKey(p, video.calib);
  const plan = planAt(video.plan.ladder, index, p, video.calib, video.media, factorOf(key));
  report("change", `${video.plan.height}p@${video.plan.outFps} -> ${describePlan(plan)} | why: ${why}`);
  console.warn("[boost] plan", `${video.plan.height}p@${video.plan.outFps} → ${plan.height}p@${plan.outFps}`, why);
  video = { ...video, plan };
  changed(watch, seconds());
  setState({ plan });
  await runSync();
}

// ---------------------------------------------------------------------------
// When the card can't hold the video's own size
// ---------------------------------------------------------------------------

/** Videos to play without frames, with the settings they were too heavy for.
 *  In memory only, like every path. */
const without = new Map<string, string>();

function setTooHeavy(next: TooHeavy | null) {
  if (JSON.stringify(next) !== JSON.stringify(state.tooHeavy)) setState({ tooHeavy: next });
}

const hopeless = (plan: Plan) => plan.overBudget && plan.gpu >= 100;

/** What would give a video that is too heavy its frames: normal speed, or a
 *  smaller size for them. */
function wayOut(p: BoostProfile, v: Video): "speed" | "size" | null {
  const key = learnedKey(p, v.calib);
  const failed = failedSteps(key, p.maxGpu);
  const plan = (q: BoostProfile, m: Media) => choosePlan(q, v.calib, m, factorOf(key), failed);
  if (v.speed > 1 && !plan(p, { ...v.media, srcFps: v.media.srcFps / v.speed }).overBudget) return "speed";
  if (p.allowSmaller) return null;
  const small = plan({ ...p, allowSmaller: true }, v.media);
  return small.rows < v.plan.rows && !hopeless(small) && !failed(small) ? "size" : null;
}

/** Take the frames away from a video too heavy for them, and say why. */
function goWithout(p: BoostProfile, v: Video, speed: number | null, ask: boolean) {
  const { plan } = v;
  reportSize(v, false);
  if (state.tooHeavy?.speed !== speed) {
    report("choice", speed ? `too heavy at speed x${speed}: no new frames until it is normal again` : `too heavy at this size: no new frames, ${ask ? "the viewer is asked" : "as the viewer chose"}`);
    if (speed) setState({ notice: t("At this speed the video needs more frames than your card can make, so it plays without new ones.") });
  }
  setTooHeavy({ height: plan.maxHeight > 0 ? plan.height : null, gpu: plan.gpu, limit: p.maxGpu, speed, ask: ask && !speed });
  if (state.plan) setState({ plan: null, gpuNow: null });
}

let sized = "";

/** Once per video and size: what RIFE works at, next to the video's own size. */
function reportSize(v: Video, running: boolean) {
  const line = describeSize(v.plan, running);
  if (sized !== v.path + line) report("size", line);
  sized = v.path + line;
}

/** This video goes on without Boost's frames, as the viewer wants. */
export function boostPlayWithout() {
  if (!video || !state.tooHeavy) return;
  without.set(video.path, video.settings);
  report("choice", "the viewer plays this video without new frames");
  setTooHeavy({ ...state.tooHeavy, ask: false });
}

/** From now on new frames may be smaller than the video. */
export function boostAllowSmaller(): Promise<void> {
  report("choice", "the viewer allows smaller new frames");
  const { config } = state;
  return boostSaveConfig({ ...config, profile: { ...config.profile, allowSmaller: true } });
}

// ---------------------------------------------------------------------------
// When RIFE can't run
// ---------------------------------------------------------------------------

/** Times RIFE broke. It gets one more chance per video, twice in all. */
let failures = 0;
let rifeFailed = false;
let failedFile = "";
let tooSlow = false;

const TOO_SLOW = "This graphics card is too slow for AI frames with this model.";

/** Give the viewer smooth playback and a reason instead of a broken picture.
 *  A video too heavy for the card says nothing about the next one. */
function failRife(detail: string, reason = explainFailure(detail)) {
  if (rifeFailed) return;
  rifeFailed = true;
  failedFile = playing;
  tooSlow = reason === TOO_SLOW;
  if (!tooSlow) failures++;
  console.warn("[boost] frame generation failed", detail);
  report("failed", `${detail || "no detail"} | ${reason} | using Smooth instead`);
  setState({
    fallback: true,
    error: `${t("Frame generation failed to start")}. ${t(reason)} ${t("Smooth mode is on instead.")}`,
  });
}

function retryRife() {
  rifeFailed = false;
  if (state.fallback) setState({ fallback: false, error: null });
}

const mayRetry = () => tooSlow || failures < 2;

// ---------------------------------------------------------------------------
// Making mpv match
// ---------------------------------------------------------------------------

const VF_LABEL = "@harborfg";
let appliedShader: string | null = null;
let appliedVf: string | null = null;
/** How Boost set mpv's timing, null while it is Harbor's own. */
let appliedTiming: "display" | "audio" | "smooth" | null = null;
/** RTX Video HDR gave its place in the filter chain to ours. */
let rtxHeld = false;

/** What Boost rules in mpv at this moment; the player's own options wait. */
export const boostRules = () => ({ timing: appliedTiming !== null, filters: appliedVf !== null });

async function holdRtx(hold: boolean) {
  if (hold === rtxHeld) return;
  rtxHeld = hold;
  // Taken out if it was on, and put in if it is on by then.
  if (host.rtxHdr) await applyRtxHdr(!hold);
}
/** Grows the filter's frame buffer after mpv reported it too small. */
let bufferGrow = 1;
let bufferRetryAt = 0;

const filterPresent = async () => (await mpvGet("vf")).includes("harborfg");

/** How often in a row mpv did not take the filter. */
let refused = 0;
const MAX_REFUSALS = 3;

async function removeFilter() {
  if (await filterPresent()) {
    await guardPosition();
    await mpvCmd(["vf", "remove", VF_LABEL]).catch(() => {});
  }
  await hwdecForFilter(false);
  appliedVf = null;
  await holdRtx(false);
}

/** mpv's clock: `display` locks frames to the screen, `audio` lets a
 *  variable-refresh screen follow, `smooth` blends frames to the screen. */
async function setTiming(want: typeof appliedTiming) {
  if (want === appliedTiming) return;
  const own = want == null;
  const interpolation = own ? host.motionInterp : want === "smooth";
  const lock = want === "display" || want === "smooth" || (own && host.motionInterp);
  await mpvSet("video-sync", lock ? "display-resample" : "audio").catch(() => {});
  await mpvSet("interpolation", interpolation).catch(() => {});
  if (interpolation) await mpvSet("tscale", "oversample").catch(() => {});
  appliedTiming = want;
}

async function syncShader(p: BoostProfile | null) {
  const want =
    p && p.scalingType !== "Off"
      ? await invoke<string>("boost_shader", { kind: p.scalingType, sharpness: p.sharpness })
      : null;
  if (!want && !appliedShader) return;
  const current = samePath(await mpvGet("glsl-shaders"));
  if (appliedShader && (appliedShader !== want || !current.includes(samePath(appliedShader)))) {
    await mpvCmd(["change-list", "glsl-shaders", "remove", appliedShader]).catch(() => {});
    appliedShader = null;
  }
  if (want && !current.includes(samePath(want))) await mpvCmd(["change-list", "glsl-shaders", "append", want]);
  appliedShader = want;
}

/** The script on disk for these options, so that a look every few seconds
 *  does not go through Rust for the same answer. */
let script = { key: "", path: "" };

async function scriptFor(opts: Record<string, unknown>): Promise<string> {
  const key = JSON.stringify(opts);
  if (script.key !== key) script = { key, path: await invoke<string>("boost_framegen_script", { opts }) };
  return script.path;
}

/** The settings the viewer was told are too much. */
let warned = "";

/** The filter this video needs: null for none, undefined while no video plays. */
async function wantedFilter(p: BoostProfile): Promise<string | null | undefined> {
  const v = await planVideo(p);
  if (!v) return undefined;
  const { plan } = v;
  if (plan.idle) {
    reportSize(v, false);
    setTooHeavy(null);
    return null;
  }
  const answer = without.get(v.path);
  const way = plan.overBudget ? wayOut(p, v) : null;
  if (way || answer === v.settings) {
    goWithout(p, v, way === "speed" && answer !== v.settings ? v.speed : null, answer === undefined);
    return null;
  }
  setTooHeavy(null);
  if (hopeless(plan)) {
    reportSize(v, false);
    failRife(`needs ${Math.round(plan.share * 100)}% of this card at the lightest step`, TOO_SLOW);
    return null;
  }
  reportSize(v, true);
  if (plan.overBudget && warned !== v.settings) {
    warned = v.settings;
    setState({ notice: t("Your GPU can't reach this output with these settings. Try RIFE 4.6 or Auto output.") });
  }
  const threads = p.gpuThreads || v.calib.threads || 2;
  const path = await scriptFor({
    model: p.model,
    num: plan.num,
    den: plan.den,
    flowScale: p.flowScale,
    sceneDetect: p.sceneDetect,
    gpuId: p.gpuId,
    gpuThreads: threads,
    maxHeight: plan.maxHeight,
  });
  const { conc, buffered } = filterSizes(p.lookahead, threads, plan, bufferGrow);
  return `${VF_LABEL}:vapoursynth=file=[${path.replace(/\\/g, "/")}]:buffered-frames=${buffered}:concurrent-frames=${conc}`;
}

async function sync(): Promise<void> {
  if (!state.on) {
    await syncShader(null).catch(() => {});
    await removeFilter();
    await setTiming(null);
    video = null;
    setTooHeavy(null);
    if (state.plan || state.fallback || state.gpuNow != null) setState({ plan: null, gpuNow: null, fallback: false });
    return;
  }
  const mine = life;
  const p = state.config.profile;
  await syncShader(p);

  if (rifeFailed && p.frameGeneration === "RIFE" && mayRetry()) {
    const file = await mpvGet("path");
    if (file && file !== failedFile) retryRife();
  }
  let filter: string | null | undefined = null;
  if (p.frameGeneration === "RIFE" && !rifeFailed) {
    try {
      filter = await wantedFilter(p);
    } catch (e) {
      if (e === GONE || mine !== life) throw GONE;
      failRife(errText(e));
    }
    if (filter === undefined) return; // no video yet: keep whatever is there
  }
  if (mine !== life) throw GONE;
  if (filter) {
    const present = await filterPresent();
    if (appliedVf !== filter || !present) {
      await guardPosition();
      if (present) await mpvCmd(["vf", "remove", VF_LABEL]).catch(() => {});
      await holdRtx(true);
      await hwdecForFilter(true);
      appliedVf = null;
      try {
        await mpvCmd(["vf", "add", filter]);
      } catch (e) {
        if (mine !== life || ++refused < MAX_REFUSALS) throw e;
        refused = 0;
        failRife(errText(e));
        return void (syncAgain = true); // to what is used instead
      }
      refused = 0;
      appliedVf = filter;
      appliedAt = seconds();
      clock = [];
      report("filter", filter.replace(/file=\[.*\/([^/\]]+)\]/, "$1"));
      console.warn("[boost] apply", { model: p.model, plan: video ? `${video.plan.height}p@${video.plan.outFps}` : null });
    }
    await setTiming(video?.sync ?? "display");
  } else {
    if (appliedVf || rtxHeld || (await filterPresent())) await removeFilter();
    const smooth = p.frameGeneration === "Smooth" || (p.frameGeneration === "RIFE" && rifeFailed);
    await setTiming(smooth ? "smooth" : null);
    if (p.frameGeneration !== "RIFE" || rifeFailed) {
      video = null;
      setTooHeavy(null);
      if (state.plan) setState({ plan: null });
    }
  }
}

let syncing: Promise<void> | null = null;
let syncAgain = false;
function runSync(): Promise<void> {
  if (syncing) {
    syncAgain = true;
    return syncing;
  }
  syncing = (async () => {
    do {
      syncAgain = false;
      const mine = life;
      await sync().catch((e) => {
        if (e === GONE || mine !== life) return;
        report("error", errText(e));
        if (!rifeFailed) setState({ error: t(explainFailure(errText(e))) });
      });
    } while (syncAgain);
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

// ---------------------------------------------------------------------------
// Watching playback, once a second
// ---------------------------------------------------------------------------

const WATCH_PROPS = [
  "eof-reached",
  "time-pos",
  "speed",
  "pause",
  "paused-for-cache",
  "seeking",
  "demuxer-cache-duration",
  "demuxer-via-network",
  "vsync-jitter",
];
const VARIABLE_JITTER = 0.3;
const SPEED_HOLD_SECONDS = 4;

let clock: Pace = [];
let recentGpu: number[] = [];
let jitters: number[] = [];
let ticks = 0;
let watching = false;
let wasPaused = false;
let ramMb: number | null = null;

/** A filter that gives no frame at all for this long has hung. The picture
 *  stands still meanwhile, so it is not left to the controller's patience. */
const STUCK_SECONDS = 12;
let still: { pos: number; since: number } | null = null;

const stopSampling = () => void invoke("boost_sample_stop").catch(() => {});

async function look() {
  const p = state.config.profile;
  const v = video;
  if (!state.on || state.busy || state.calibrating || !appliedVf || !v || syncing) return;
  const full = ticks++ % 5 === 0;
  const s = await invoke<{ props: Props; gpu: number | null; vramMb: number | null }>("boost_sample", {
    names: full ? [...WATCH_PROPS, ...LINE_PROPS] : WATCH_PROPS,
    gpuId: p.gpuId,
  });
  if (!state.on) stopSampling(); // switched off while this reading was on its way
  if (v !== video) return;
  const now = seconds();
  const pos = Number(s.props["time-pos"] ?? 0);
  notePos(pos);
  const paused = s.props.pause === "yes";
  const cache = Number(s.props["demuxer-cache-duration"] ?? NaN);
  const starving = s.props["paused-for-cache"] === "yes" || (cache < 2 && s.props["demuxer-via-network"] === "yes");
  // No position at all: mpv is still opening a file, or the last one has ended.
  const noFile = s.props["time-pos"] == null || s.props["eof-reached"] === "yes";
  const waiting = paused || starving || noFile || s.props.seeking === "yes";
  // mpv calls it seeking until the first frame arrives, which a hung filter never sends.
  const noData = starving || (s.props["demuxer-via-network"] === "yes" && !(cache >= 2));
  if (paused || noData || noFile) still = null;
  else if (still?.pos !== pos) still = { pos, since: now };
  else if (now - Math.max(still.since, appliedAt) >= STUCK_SECONDS) {
    still = null;
    failRife(`no answer from the graphics driver: no frame for ${STUCK_SECONDS} s`);
    await runSync();
    return;
  }
  if (waiting) clock = [];
  const { ratio, jumped } = waiting ? { ratio: null, jumped: false } : pace(clock, now, pos, Number(s.props.speed ?? 1));
  const valid = !waiting && !jumped && Number(s.props.speed ?? 1) === v.speed && now - appliedAt > SETTLE_SECONDS;

  if (s.gpu != null) recentGpu = [...recentGpu.slice(-4), s.gpu];
  const shown = median(recentGpu);
  if (shown != null && Math.round(shown) !== state.gpuNow) setState({ gpuNow: Math.round(shown) });

  const verdict = observe(watch, { t: now, gpu: s.gpu, ratio, valid }, p.maxGpu);
  const key = learnedKey(p, v.calib);
  if (full) {
    if (ticks % 30 === 1) {
      ramMb = await invoke<{ total: number }>("harbor_process_memory").then((m) => Math.round(m.total / 1048576)).catch(() => null);
    }
    reportLine({ plan: v.plan, props: s.props, ratio, gpu: recentGpu, gpuMedian: gpuMedian(watch), limit: p.maxGpu, vramMb: s.vramMb, ramMb, judged: valid });
  }

  if (verdict.action === "down") {
    const { plan } = v;
    const use = verdict.gpu;
    const over = verdict.reason === "overload";
    // Far below what was measured: a game took the card, or the power did.
    const passing = over
      ? verdict.ratio < FACTOR_MIN || v.battery !== !!screen?.battery
      : factorFromUse(plan, use ?? 100) < FACTOR_MIN;
    const why = over
      ? `only ${Math.round(verdict.ratio * 100)}% of the frames arrived in time, GPU ${use == null ? "unknown" : `${Math.round(use)}%`}`
      : `GPU ${Math.round(use ?? 0)}% stayed over the ${p.maxGpu}% limit`;
    const fits = over ? verdict.ratio : (p.maxGpu - BASE_LOAD) / Math.max(1, (use ?? 100) - BASE_LOAD);
    const next = stepDown(plan, plan.share * fits);
    if (next < 0 && !over) {
      // Already at the lightest step and the picture is fine: something else
      // uses the card, and there is nothing to learn from that.
      changed(watch, now);
      return;
    }
    // The lightest step has nothing below it to go on with: what it says about
    // the card is not kept beyond the pause below.
    if (!passing && next >= 0) setFactor(key, learn(factorOf(key), over ? plan.share * verdict.ratio : factorFromUse(plan, use ?? 100)));
    // Going over the limit does not hurt the picture, so it is tried again sooner.
    // So is the lightest step: with it, these videos get no new frames at all.
    markFailed(key, plan, over ? null : p.maxGpu, passing || !over || next < 0);
    if (next >= 0) {
      const smaller = plan.ladder[next].rows < plan.rows;
      setState({
        notice: smaller
          ? t("New frames are made at a smaller size now, to keep playback smooth.")
          : t("Boost makes fewer frames now, to keep playback smooth."),
      });
      await changeTo(next, why);
    } else if (over && wayOut(p, v)) {
      // The new plan knows this one failed, finds none left and asks the viewer.
      report("change", `${plan.height}p@${plan.outFps} -> none | why: ${why}`);
      video = null;
      planWhy = "the card could not keep up";
      await runSync();
    } else if (over) {
      failRife(`${why}, nothing lighter left`, TOO_SLOW);
      await runSync();
    }
    return;
  }

  // A pause or a seek hides a filter reload: the only time to go up mid-video.
  if (((paused && !wasPaused) || jumped) && mayRaise(watch, now, p.maxGpu, false)) {
    learnFromUse(key, v.plan);
    const better = choosePlan(p, v.calib, v.media, factorOf(key), failedSteps(key, p.maxGpu));
    if (better.index < v.plan.index && better.share >= v.plan.share * (1 + MIN_GAIN)) {
      await changeTo(better.index, "the card had room to spare for 10 minutes");
    }
  }
  wasPaused = paused;

  // Frames keep coming and the card is free, yet the screen's clock wanders:
  // a variable-refresh screen. Let it follow the video instead.
  if (p.sync === "auto" && v.sync === "display" && valid && (ratio ?? 0) >= 0.97 && (gpuMedian(watch) ?? 100) < 90) {
    jitters = [...jitters.slice(-29), Number(s.props["vsync-jitter"] ?? 0)];
    if (jitters.length === 30 && (median(jitters) ?? 0) > VARIABLE_JITTER && screen) {
      report("screen", `refresh rate wanders (jitter ${median(jitters)?.toFixed(2)}): treating ${screen.id} as variable refresh`);
      markVariable(screen.id);
      video = { ...v, sync: "audio" };
      await setTiming("audio");
    }
  }
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Download whatever the current profile needs, with progress. */
async function ensureInstalled(p: BoostProfile): Promise<void> {
  const s = await boostStatus();
  const needFg = p.frameGeneration === "RIFE";
  const missing =
    (p.scalingType !== "Off" && !s.shaders) || (needFg && (!s.runtime || !s.rife || !s.models.includes(p.model)));
  if (!missing) return;
  const unlisten = await listen<BoostProgress>("boost-progress", (e) => setState({ progress: e.payload }));
  try {
    setState({ progress: { step: "Preparing", done: 0, total: 0 } });
    await invoke("boost_install", { framegen: needFg, model: p.model });
  } catch (e) {
    report("install", errText(e));
    throw e;
  } finally {
    unlisten();
    setState({ progress: null });
  }
}

/** What is being fetched right now, for the button and the settings. */
export const stepLabel = (step: string) => (step === "Preparing" ? t("Preparing") : `${t("Downloading")} ${t(step)}`);

export async function boostSetOn(on: boolean): Promise<void> {
  if (!boostSupported() || state.busy) return;
  setState({ busy: true, error: null });
  try {
    if (on) {
      failures = 0;
      without.clear();
      retryRife();
      void reportSystem().then(() => reportSettings(state.config.profile));
      await ensureInstalled(state.config.profile);
    }
    setState({ on });
    persistOn(on);
    report("boost", on ? "on" : "off");
    if (!on) stopSampling();
    await runSync();
  } catch (e) {
    setState({ on: false, error: t(explainFailure(errText(e))) });
    persistOn(false);
    await runSync();
  } finally {
    setState({ busy: false });
  }
}

export function boostToggle(): Promise<void> {
  return boostSetOn(!state.on);
}

export async function boostSaveConfig(config: BoostConfig): Promise<void> {
  const next = { ...config, v: CONFIG_VERSION };
  store(STORAGE_KEY, JSON.stringify(next));
  failures = 0;
  retryRife();
  setState({ config: next, error: null, notice: null });
  reportSettings(next.profile);
  if (!next.remember) persistOn(false);
  if (!state.on || !boostSupported()) return;
  setState({ busy: true });
  try {
    await ensureInstalled(next.profile);
    await runSync();
  } catch (e) {
    setState({ error: t(explainFailure(errText(e))) });
  } finally {
    setState({ busy: false });
  }
}

export function boostClearError() {
  setState({ error: null });
}

export function boostClearNotice() {
  setState({ notice: null });
}

// ---------------------------------------------------------------------------
// Life with the player
// ---------------------------------------------------------------------------

/** A new player knows none of our filters yet. */
function resetPlayer() {
  keepWhatUseShowed();
  life++;
  sized = "";
  script = { key: "", path: "" };
  appliedShader = null;
  appliedVf = null;
  appliedTiming = null;
  rtxHeld = false;
  video = null;
  clock = [];
  still = null;
  recentGpu = [];
  jitters = [];
  bufferGrow = 1;
  bufferRetryAt = 0;
  forgetErrors();
  setState({ plan: null, gpuNow: null, tooHeavy: null });
}

/** mpv gives the cause of a failed script a few lines after the failure. */
const CAUSE_MS = 300;
let errorLines: string[] = [];
let errorTimer: number | undefined;

function onVsError(e: Event) {
  if (!state.on || state.config.profile.frameGeneration !== "RIFE" || rifeFailed) return;
  // One failure logs several lines; the retry below already covers them.
  if (Date.now() - bufferRetryAt < 3000) return;
  const detail = String((e as CustomEvent).detail ?? "").trim();
  if (detail.includes("only have frames starting from") && bufferGrow < 2) {
    // mpv dropped a frame RIFE still needed: the buffer was too small for
    // this plan. Reload with a bigger one rather than switching RIFE off.
    bufferGrow *= 2;
    bufferRetryAt = Date.now();
    appliedVf = null;
    report("filter", "buffer was too small, trying a bigger one");
    void runSync();
    return;
  }
  errorLines.push(detail);
  errorTimer ??= window.setTimeout(() => {
    const cause = causeOf(errorLines);
    forgetErrors();
    if (!state.on) return;
    failRife(cause);
    void runSync();
  }, CAUSE_MS);
}

function forgetErrors() {
  window.clearTimeout(errorTimer);
  errorTimer = undefined;
  errorLines = [];
}

/** Called by the player control while mounted: keeps mpv in sync across
 *  episode changes and player restarts, and reacts to VapourSynth failures. */
export function boostAttach(): () => void {
  if (!boostSupported()) return () => {};
  resetPlayer();
  const { config, on } = choices();
  setState({ config, on: config.remember ? on : state.on });
  if (mayRetry()) retryRife();
  window.addEventListener("harbor:vapoursynth-error", onVsError);
  if (state.on) void reportSystem().then(() => reportSettings(state.config.profile));

  // Remembered from the previous episode: wait until the episode is really
  // playing (first frames shown, resume seek done) before adding filters,
  // otherwise Harbor's "no video yet" watchdog would switch streams.
  const started = Date.now();
  let ready = !state.on;
  let starting = false;
  const start = async () => {
    const [width, pos] = [await mpvNum("width"), await readPos()];
    if (!((width > 0 && pos > 0.5) || Date.now() - started > 60_000)) return;
    if (!state.on || state.busy) return;
    quietFor(15_000);
    try {
      await ensureInstalled(state.config.profile);
      ready = true;
    } catch (e) {
      setState({ on: false, error: t(explainFailure(errText(e))) });
    }
  };
  const keep = window.setInterval(() => {
    if (!state.on || state.busy || starting) return;
    if (ready) return void runSync();
    starting = true;
    void start().finally(() => {
      starting = false;
      if (ready && state.on) void runSync();
    });
  }, 2500);
  const eye = window.setInterval(() => {
    if (watching || !ready) return;
    watching = true;
    void look()
      .catch((e) => console.warn("[boost] watch", errText(e)))
      .finally(() => {
        watching = false;
      });
  }, 1000);

  return () => {
    window.removeEventListener("harbor:vapoursynth-error", onVsError);
    window.clearInterval(keep);
    window.clearInterval(eye);
    stopSampling();
    resetPlayer();
    if (!state.config.remember && state.on) {
      setState({ on: false });
      persistOn(false);
    }
  };
}
