/** The facts of a source in the words the picker uses for all addons. */
import { t } from "@/lib/i18n";
import { trackLanguage } from "@/lib/i18n/format";
import type { AudioCodec, ScoredStream } from "@/lib/streams/types";
import { formatSize } from "./picker-utils";

const AUDIO: Partial<Record<AudioCodec, string>> = {
  Atmos: "Dolby Atmos",
  "DTS-HD MA": "DTS-HD",
  "DD+": "Dolby Digital+",
  AC3: "Dolby Digital",
};
const HDR: Record<NonNullable<ScoredStream["hdrFormat"]>, string> = {
  HDR10: "HDR10",
  "HDR10+": "HDR10+",
  DV: "Dolby Vision",
  "DV+HDR10": "Dolby Vision",
  HLG: "HLG",
};
const ROUGH: Partial<Record<ScoredStream["source"], string>> = {
  CAM: "Cam Recording",
  TS: "Telesync",
  HDTS: "HD Telesync",
  TC: "Telecine",
  SCR: "Screener",
};

export function sourceText(s: ScoredStream): string | null {
  if (ROUGH[s.source]) return t(ROUGH[s.source]!);
  if (s.remux || s.source === "REMUX") return "BluRay REMUX";
  return s.source === "Other" ? null : s.source;
}

export const sizeText = (s: ScoredStream) => (s.size == null ? null : formatSize(s.size));

/** 6 channels are written 5.1; stereo is what everything has and says nothing. */
export function audioText(s: ScoredStream): string | null {
  const { codec, channels } = s.audio;
  const parts = [codec === "Other" ? null : (AUDIO[codec] ?? codec), channels >= 6 ? `${channels - 1}.1` : null].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : null;
}

const MOST_LANGUAGES = 4;
export function languagesText(s: ScoredStream): string | null {
  const names = [...new Set(s.audioLanguages.filter((l) => l && l.toLowerCase() !== "unknown").map(trackLanguage))];
  if (names.length === 0) return null;
  const more = names.length - MOST_LANGUAGES;
  return more > 0 ? `${names.slice(0, MOST_LANGUAGES).join("، ")} ${t("+{n} more", { n: more })}` : names.join("، ");
}

export function pictureText(s: ScoredStream): string | null {
  const parts = [s.codec === "Other" ? null : s.codec, s.hdrFormat && HDR[s.hdrFormat]].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}
