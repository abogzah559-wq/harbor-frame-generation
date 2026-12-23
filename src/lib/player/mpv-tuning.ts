import type { Settings } from "@/lib/settings";
import { audioDeviceForMpv } from "./audio-device";

const QUALITY_LINES: Record<Settings["mpvQuality"], string[]> = {
  balanced: [],
  performance: [
    "scale=bilinear",
    "cscale=bilinear",
    "dscale=bilinear",
    "dither=no",
    "deband=no",
    "vd-lavc-fast=yes",
    "interpolation=no",
    "hdr-compute-peak=no",
  ],
  quality: [
    "scale=ewa_lanczossharp",
    "cscale=ewa_lanczossharp",
    "dscale=mitchell",
    "deband=yes",
    "deband-iterations=2",
    "dither-depth=auto",
    "correct-downscaling=yes",
    "linear-downscaling=yes",
    "sigmoid-upscaling=yes",
    "hdr-compute-peak=yes",
  ],
};

/** Twice what mpv.rs asks for anyway (512 MiB, 300 s ahead, 4 s after a stall),
 *  and a few seconds in hand before the picture starts. */
const BIG_BUFFER = [
  "cache=yes",
  "cache-secs=600",
  "demuxer-max-bytes=1024MiB",
  "demuxer-readahead-secs=600",
  "cache-pause-initial=yes",
  "cache-pause-wait=8",
];

export function compileMpvOptions(s: Settings): string {
  const lines: string[] = [...(QUALITY_LINES[s.mpvQuality] ?? [])];
  if (s.mpvHwdec === "on") lines.push("hwdec=yes");
  else if (s.mpvHwdec === "off") lines.push("hwdec=no");
  if (s.mpvBufferBoost) lines.push(...BIG_BUFFER);
  if (s.mpvDownmixStereo) lines.push("audio-channels=stereo");
  const audioDevice = audioDeviceForMpv(s);
  if (audioDevice !== "auto") lines.push(`audio-device=${audioDevice}`);
  if (s.playerHdrToSdr && s.playerDisplayPanel !== "auto") {
    lines.push(`target-contrast=${s.playerDisplayPanel === "oled" ? "inf" : "1000"}`);
  }
  for (const [k, v] of Object.entries(s.mpvTweaks ?? {})) {
    if (v !== "" && v != null) lines.push(`${k}=${v}`);
  }
  return lines.join("\n");
}

export function svpMpvLines(s: Settings, svpActive: boolean): string {
  if (!svpActive || !s.svpVpyPath) return "";
  const vpy = s.svpVpyPath.replace(/\\/g, "/");
  return [`vf=vapoursynth=[${vpy}]`, "hwdec=auto-copy", "hr-seek-framedrop=no"].join("\n");
}

export function mergeMpvOptions(s: Settings, svpActive: boolean): string | undefined {
  const merged = [compileMpvOptions(s), svpMpvLines(s, svpActive), s.mpvExtraOptions || ""]
    .filter((p) => p.trim())
    .join("\n");
  return merged.trim() ? merged : undefined;
}

const RISKY = /^(scripts?|load-script|input-ipc-server|input-conf|input-cmdlist|ytdl-raw-options)$/i;

export type MpvLineCheck = { valid: number; skipped: number; risky: string[] };

export function validateMpvOptions(raw: string): MpvLineCheck {
  let valid = 0;
  let skipped = 0;
  const risky: string[] = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const body = t.replace(/^--/, "");
    const key = body.split("=")[0].trim();
    if (/^[a-z0-9-]+(=.*)?$/i.test(body) && key) {
      valid++;
      if (RISKY.test(key)) risky.push(key);
    } else {
      skipped++;
    }
  }
  return { valid, skipped, risky };
}
