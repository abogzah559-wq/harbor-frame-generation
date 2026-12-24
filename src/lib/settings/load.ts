import {
  DEFAULT_THEME,
  FONT_PAIRS,
  isKnownPreset,
  type CustomColors,
  type ThemeSettings,
} from "@/lib/theme";
import { languageName } from "@/lib/subtitles/language";
import { sanitizeSeekStep } from "@/lib/seek-step";
import { migrateModelId } from "@/lib/ai-models";
import { oneAvatar } from "@/lib/avatar-source";
import { DEFAULT, STORAGE_KEY } from "./defaults";
import { sanitizeSettings } from "./sanitize";
import type { Settings } from "./types";

const HEX_RE = /^#[0-9a-f]{6}$/i;

function legacySeekStep(direction: "back" | "forward"): number | undefined {
  try {
    const raw = localStorage.getItem(`harbor.seek-step.${direction}`);
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  } catch {
    return undefined;
  }
}

function sanitizeCustomColors(c: unknown): CustomColors | null {
  if (!c || typeof c !== "object") return null;
  const obj = c as Partial<CustomColors>;
  const keys: Array<keyof CustomColors> = [
    "canvas",
    "surface",
    "elevated",
    "raised",
    "ink",
    "inkMuted",
    "inkSubtle",
    "edge",
    "accent",
    "danger",
  ];
  const out = {} as CustomColors;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v !== "string" || !HEX_RE.test(v)) return null;
    out[k] = v;
  }
  return out;
}

export function sanitizeTheme(t: Partial<ThemeSettings> | undefined): ThemeSettings {
  if (!t || typeof t !== "object") return DEFAULT_THEME;
  const isBuiltIn = typeof t.preset === "string" && t.preset !== "custom" && isKnownPreset(t.preset);
  const isUserPreset = typeof t.preset === "string" && t.preset.startsWith("user:");
  const isPreset = isBuiltIn || isUserPreset;
  const isCustom = t.preset === "custom";
  const fontOk = typeof t.fontPair === "string" && t.fontPair in FONT_PAIRS;
  const dimOk = typeof t.backgroundDim === "number" && t.backgroundDim >= 0 && t.backgroundDim <= 1;
  const imgOk = t.backgroundImage == null || (typeof t.backgroundImage === "string" && t.backgroundImage.length < 3_000_000);
  const customColors = sanitizeCustomColors(t.customColors);
  const preset: ThemeSettings["preset"] = isPreset
    ? (t.preset as ThemeSettings["preset"])
    : isCustom && customColors
      ? "custom"
      : DEFAULT_THEME.preset;
  return {
    preset,
    fontPair: fontOk ? (t.fontPair as ThemeSettings["fontPair"]) : DEFAULT_THEME.fontPair,
    backgroundDim: dimOk ? (t.backgroundDim as number) : DEFAULT_THEME.backgroundDim,
    backgroundImage: imgOk ? (t.backgroundImage ?? null) : null,
    customColors,
    ...(t.fontPicked === true ? { fontPicked: true } : {}),
    customFontId: typeof t.customFontId === "string" ? t.customFontId : null,
  };
}

let read: { raw: string; settings: Readonly<Settings> } | null = null;

/** The settings of now, for code outside React. They can hold a background
 *  picture of several megabytes and are asked for once per card, so they are
 *  parsed once per change. Shared by all callers: not to be modified. */
export function storedSettings(): Readonly<Settings> {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return loadStoredSettings();
  if (read?.raw !== raw) read = { raw, settings: loadStoredSettings() };
  return read.settings;
}

/** Defaults that changed once for everybody. Each one is applied to settings
 *  saved before it and then marked as done, so a later choice stays. */
type Flags = {
  _subStyleV2?: boolean;
  _heroFullV1?: boolean;
  _nuvioLayoutV1?: boolean;
  _mpvEmbedV3?: boolean;
  _mpvEmbedV4?: boolean;
  _anime4kIndicatorOffV1?: boolean;
  _pickerLayoutStremio?: boolean;
  _pickerLayoutStremioV2?: boolean;
  _stremioDeeplinkOnByDefault?: boolean;
  _anilistSyncOnV1?: boolean;
  _rememberLastStreamOnV1?: boolean;
  _streamSortAddonV1?: boolean;
  _uiScaleScreenV1?: boolean;
  _aiAutoOnV1?: boolean;
  _subSourcesV1?: boolean;
};

/** Nothing to change on a new install: without these, the second start would
 *  undo what was chosen during the first. */
const DONE: Required<Flags> = {
  _subStyleV2: true,
  _heroFullV1: true,
  _nuvioLayoutV1: true,
  _mpvEmbedV3: true,
  _mpvEmbedV4: true,
  _anime4kIndicatorOffV1: true,
  _pickerLayoutStremio: true,
  _pickerLayoutStremioV2: true,
  _stremioDeeplinkOnByDefault: true,
  _anilistSyncOnV1: true,
  _rememberLastStreamOnV1: true,
  _streamSortAddonV1: true,
  _uiScaleScreenV1: true,
  _aiAutoOnV1: true,
  _subSourcesV1: true,
};

function freshSettings(): Settings {
  return {
    ...DEFAULT,
    ...DONE,
    seekBackStepSec: sanitizeSeekStep(legacySeekStep("back"), DEFAULT.seekBackStepSec),
    seekForwardStepSec: sanitizeSeekStep(legacySeekStep("forward"), DEFAULT.seekForwardStepSec),
  };
}

function parseStored(raw: string): (Partial<Settings> & Flags) | null {
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function migrate(parsed: Partial<Settings> & Flags): void {
  if (!parsed._pickerLayoutStremioV2 && parsed.pickerLayout === "condensed") parsed.pickerLayout = "stremio";
  if (!parsed._stremioDeeplinkOnByDefault) parsed.stremioDeeplinkInstall = true;
  if (!parsed._anilistSyncOnV1) parsed.anilistAutoSync = true;
  if (!parsed._rememberLastStreamOnV1) parsed.rememberLastStream = true;
  if (!parsed._streamSortAddonV1 && parsed.streamSort === "harbor") parsed.streamSort = "addon";
  if (!parsed._mpvEmbedV3 || !parsed._mpvEmbedV4) parsed.playerMpvEmbed = true;
  if (!parsed._anime4kIndicatorOffV1) parsed.playerAnime4kIndicator = false;
  // new home layout (built-in collections between rows, Arabic rows last):
  // a saved manual order would pin the old arrangement, so start fresh
  if (!parsed._nuvioLayoutV1 && parsed.homeRows) parsed.homeRows = { ...parsed.homeRows, order: [] };
  // the size now follows the screen; one the viewer chose stays
  if (!parsed._uiScaleScreenV1 && parsed.uiScale === 1) parsed.uiScale = DEFAULT.uiScale;
  // Arabic subtitles start by themselves; the switch counts again from here on
  if (!parsed._aiAutoOnV1) parsed.aiAutoTranslate = true;
  // OpenSubtitles used to be on whatever was saved; its switch counts from here on
  if (!parsed._subSourcesV1 && parsed.subProvidersEnabled) {
    parsed.subProvidersEnabled = { ...parsed.subProvidersEnabled, opensubtitles: true };
  }
  // the home banner now runs edge to edge by default
  if (!parsed._heroFullV1) parsed.heroFull = true;
  if (!parsed._subStyleV2) {
    if (parsed.subFontSize === 55) parsed.subFontSize = DEFAULT.subFontSize;
    if (parsed.subBorderSize === 3) parsed.subBorderSize = DEFAULT.subBorderSize;
    if (parsed.subMarginY === 22) parsed.subMarginY = DEFAULT.subMarginY;
  }
  Object.assign(parsed, DONE);
}

export function loadStoredSettings(rawKey: string = STORAGE_KEY): Settings {
  const raw = localStorage.getItem(rawKey);
  const parsed = raw ? parseStored(raw) : null;
  if (!parsed) return freshSettings();
  migrate(parsed);
  const kept: Record<string, unknown> = { ...parsed };
  for (const gone of ["scrapers", "scrapersAcknowledged", "_scrapersV2"]) delete kept[gone];
  const s = sanitizeSettings(parsed);
  return {
    // Marks of finished migrations, and settings of a newer version.
    ...kept,
    ...s,
    ...oneAvatar(s),
    aiSearchModel: s.aiSearchModel && migrateModelId(s.aiSearchModel),
    subProvidersEnabled: { ...s.subProvidersEnabled, wyzie: false },
    preferredSubLangs: s.preferredSubLangs.map(languageName),
    preferredAudioLangs: s.preferredAudioLangs.map(languageName),
    harborColor: HEX_RE.test(s.harborColor) ? s.harborColor : DEFAULT.harborColor,
    seekBackStepSec: sanitizeSeekStep(parsed.seekBackStepSec ?? legacySeekStep("back"), DEFAULT.seekBackStepSec),
    seekForwardStepSec: sanitizeSeekStep(
      parsed.seekForwardStepSec ?? legacySeekStep("forward"),
      DEFAULT.seekForwardStepSec,
    ),
    theme: sanitizeTheme(parsed.theme),
  };
}
