/**
 * boost-log.txt: what Boost saw and did, on this PC only. Nothing sends it
 * anywhere; a user with a problem can choose to share it. One file must be
 * enough to tell what went wrong, so it starts with the PC and its settings,
 * then each video with its plan and reason, then a line every 5 seconds.
 */
import { invoke } from "@tauri-apps/api/core";
import { redact } from "@/lib/redact";
import { stamp } from "@/lib/diag-log";
import { HARBOR_BUILD } from "@/lib/selfupdate";
import type { BoostProfile } from "./config";
import type { Calib, Plan } from "./planner";

type Gpu = { name: string; vramMb: number; driver: string; luid: string; drivesDisplay: boolean };
export type Screen = { id: string; width: number; height: number; hz: number; hdr: boolean; adapter: string; battery?: boolean };
type System = { windows: string; cpu: string; ramMb: number; hags: string; gpus: Gpu[]; screens: Screen[] };

let waiting: string[] = [];
let timer: number | null = null;

function flush() {
  timer = null;
  const lines = waiting;
  waiting = [];
  if (lines.length) invoke("boost_report", { lines }).catch(() => {});
}

export function report(tag: string, text: string) {
  waiting.push(`${stamp()} [${tag}] ${redact(text)}`);
  timer ??= window.setTimeout(flush, 1000);
}

const list = (o: Record<string, unknown>) =>
  Object.entries(o)
    .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" ");

export const describePlan = (p: Plan) =>
  p.idle
    ? `nothing to make: ${p.srcFps} fps already fills ${p.refresh} Hz`
    : `${p.srcHeight}p ${p.srcFps} fps -> ${p.height}p (${p.rows} rows) at ${p.outFps} fps (x${p.num}/${p.den}), ` +
      `needs ${Math.round(p.share * 100)}% of measured speed, expected GPU ${p.gpu}%, step ${p.index + 1}/${p.ladder.length}` +
      (p.overBudget ? ", OVER the limit" : "");

/** One line per video: do the video's own size and the size RIFE works at agree? */
export const describeSize = (p: Plan, running: boolean) =>
  `source ${p.srcCols}x${p.srcRows}, processing ${running ? `${p.cols}x${p.rows}` : "none"}, ` +
  (running && p.maxHeight > 0 ? "new frames scaled back up, " : "") +
  "the video's own frames pass through untouched";

let headed = false;

/** Once per launch: this PC. */
export async function reportSystem() {
  if (headed) return;
  headed = true;
  report("start", `Harbor boost-${HARBOR_BUILD} (this file stays on this PC)`);
  const s = await invoke<System | null>("boost_system").catch(() => null);
  if (!s) return report("pc", "unknown");
  report("pc", `${s.windows} | ${s.cpu} | ${Math.round(s.ramMb / 1024)} GB RAM | GPU scheduling ${s.hags}`);
  for (const g of s.gpus) report("gpu", `${g.name} | ${g.vramMb} MB | driver ${g.driver}${g.drivesDisplay ? " | drives a screen" : ""}`);
  for (const d of s.screens) report("screen", `${d.id} ${d.width}x${d.height} ${d.hz} Hz${d.hdr ? " HDR" : ""} on ${d.adapter}`);
}

export const reportSettings = (p: BoostProfile) => report("settings", list(p));
export const reportCalibration = (key: string, c: Calib) => report("speed", `${key}: ${list(c)}`);

/** Extra properties for the 5 second line. */
export const LINE_PROPS = [
  "estimated-vf-fps",
  "frame-drop-count",
  "decoder-frame-drop-count",
  "mistimed-frame-count",
  "vo-delayed-frame-count",
  "avsync",
  "video-sync",
  "hwdec-current",
  "current-vo",
  "display-fps",
  "video-out-params/w",
  "video-out-params/h",
  "video-out-params/pixelformat",
];

export type Props = Record<string, number | string | undefined>;

const num = (v: number | string | undefined, digits = 0) =>
  v == null || !Number.isFinite(Number(v)) ? "-" : Number(v).toFixed(digits);

let lastDrops = 0;

export function reportLine(o: {
  plan: Plan;
  props: Props;
  ratio: number | null;
  gpu: number[];
  gpuMedian: number | null;
  limit: number;
  vramMb: number | null;
  ramMb: number | null;
  judged: boolean;
}) {
  const { plan, props: p } = o;
  const drops = Number(p["frame-drop-count"] ?? 0);
  const pos = Number(p["time-pos"] ?? 0);
  const clock = [pos / 3600, (pos / 60) % 60, pos % 60].map((v) => String(Math.floor(v)).padStart(2, "0")).join(":");
  report(
    "play",
    `${clock} ${plan.height}p@${plan.outFps} delivered ${o.ratio == null ? "-" : `${Math.round(o.ratio * 100)}%`}` +
      ` | gpu ${o.gpuMedian == null ? "-" : Math.round(o.gpuMedian)} max ${o.gpu.length ? Math.round(Math.max(...o.gpu)) : "-"} of ${o.limit}` +
      ` | drops ${num(drops)} (+${Math.max(0, drops - lastDrops)}) decoder ${num(p["decoder-frame-drop-count"])}` +
      ` mistimed ${num(p["mistimed-frame-count"])} delayed ${num(p["vo-delayed-frame-count"])}` +
      ` | avsync ${num(p.avsync, 3)} jitter ${num(p["vsync-jitter"], 3)}` +
      ` | vf ${num(p["estimated-vf-fps"], 2)} display ${num(p["display-fps"], 2)} sync ${p["video-sync"] ?? "-"}` +
      ` hwdec ${p["hwdec-current"] ?? "-"} vo ${p["current-vo"] ?? "-"}` +
      ` | picture ${p["video-out-params/w"] ?? "-"}x${p["video-out-params/h"] ?? "-"} ${p["video-out-params/pixelformat"] ?? "-"}` +
      ` | vram ${o.vramMb ?? "-"} ram ${o.ramMb ?? "-"} MB${o.judged ? "" : " (settling or waiting)"}`,
  );
  lastDrops = drops;
}

export function openBoostLog(): Promise<void> {
  flush();
  return invoke("boost_open_log");
}
