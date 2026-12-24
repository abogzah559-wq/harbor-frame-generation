import { DEFAULT } from "./defaults";
import type { Settings } from "./types";

/**
 * Stored settings as the types promise them. One damaged value (an old format,
 * a hand-edited backup, null, text where a number belongs) falls back to its
 * own default, and never takes the other settings or a screen with it.
 */

type ChoiceKey = {
  [K in keyof Settings]: Settings[K] extends string ? (string extends Settings[K] ? never : K) : never;
}[keyof Settings];

/** Every setting with a fixed list of values; the type asks for all of them. */
export const CHOICES: { [K in ChoiceKey]: Record<Settings[K], 1> } = {
  animeCardRating: { mal: 1, imdb: 1 },
  posterEffect: { blur: 1, fade: 1, off: 1 },
  trailerQuality: { auto: 1, "360p": 1, "720p": 1, "1080p": 1, best: 1 },
  playerVolumeHudPosition: { center: 1, top: 1, "top-left": 1, "top-right": 1 },
  badgePlacement: { top: 1, bottom: 1 },
  watchlistBadge: { off: 1, topStart: 1, topEnd: 1, bottomStart: 1, bottomEnd: 1 },
  episodeLayout: { list: 1, strip: 1, grid: 1 },
  episodeSort: { oldest: 1, newest: 1 },
  episodeOrderProvider: { default: 1, tmdb: 1, tvdb: 1 },
  tvdbSeasonType: { aired: 1, official: 1, dvd: 1, absolute: 1, alternate: 1, regional: 1 },
  playerEngine: { auto: 1, html5: 1, mpv: 1 },
  playerChromeTheme: { auto: 1, default: 1, stremio: 1 },
  playerDisplayPanel: { auto: 1, oled: 1, lcd: 1 },
  subAlignX: { left: 1, center: 1, right: 1 },
  subAssOverride: { no: 1, yes: 1, force: 1, scale: 1, strip: 1 },
  subStyle: { shadow: 1, outline: 1, box: 1 },
  localPlaybackMode: { ask: 1, local: 1, stream: 1 },
  hoverPreviewPlacement: { over: 1, side: 1 },
  cardHoverStyle: { none: 1, default: 1, elegant: 1, frosted: 1, cinema: 1, spotlight: 1, custom: 1 },
  mpvQuality: { balanced: 1, performance: 1, quality: 1 },
  mpvHwdec: { auto: 1, on: 1, off: 1 },
  svpScope: { all: 1, anime: 1, "non-anime": 1 },
  playerHdrStage: { auto: 1, off: 1, always: 1 },
  audioProfile: { off: 1, bass: 1, voice: 1, "bass-reduce": 1, night: 1 },
  profilePromptInterval: { launch: 1, "15m": 1, "30m": 1, never: 1 },
  songCardStyle: { compact: 1, cinematic: 1 },
  homeMode: { harbor: 1, classic: 1 },
  librarySort: { recent: 1, title: 1, year: 1 },
  streamFilterLevel: { strict: 1, balanced: 1, off: 1 },
  pickerLayout: { condensed: 1, stremio: 1 },
  streamSort: { harbor: 1, addon: 1 },
  seekBarStyle: { flat: 1, glass: 1, pinstripe: 1, rainbow: 1, image: 1 },
  seekDotShape: { circle: 1, square: 1, image: 1, hidden: 1 },
  calendarSource: { library: 1, all: 1, trakt: 1, anticipated: 1, custom: 1, simkl: 1, "simkl-anticipated": 1 },
  simklAnimeTitleLanguage: { english: 1, romaji: 1, native: 1 },
  iptvLiveContainer: { ts: 1, m3u8: 1 },
  uiLanguage: { en: 1, ar: 1, pt: 1 },
};

/** Sizes a screen is laid out with, wider than any slider offers. */
const LIMITS: Partial<Record<keyof Settings, [min: number, max: number]>> = {
  posterScale: [0.4, 3],
  posterRadius: [0, 120],
  rowTitleScale: [0.5, 3],
  playerTitleScale: [0.5, 3],
  uiScale: [0.5, 3],
  heroShadow: [0, 100],
  cardBadgeLimit: [0, 12],
  subFontSize: [8, 200],
  subBorderSize: [0, 20],
  subMarginY: [0, 100],
  subOpacity: [0, 1],
  subBoxOpacity: [0, 1],
  subLineSpacing: [0, 12],
  seekBarHeight: [1, 40],
  seekBarFillOpacity: [0, 1],
  seekDotSize: [0, 200],
  streamCacheRetentionHours: [0, 1e6],
  streamCacheMaxGb: [0, 1e6],
  cwSnapshotRetentionDays: [0, 1e6],
  localMinFileSizeMb: [0, 1e7],
  bandwidthMbps: [0, 1e6],
  skipButtonHideSec: [0, 3600],
  nextEpisodeLeadSec: [-1, 3600],
  iptvEpgOffsetHours: [-24, 24],
};

/** Sent to Rust as whole numbers. */
const WHOLE = new Set<string>(["streamCacheRetentionHours", "streamCacheMaxGb", "cwSnapshotRetentionDays"]);

/** Default is null, and text when set. */
const NULL_OR_TEXT = new Set<string>([
  "harborAvatar",
  "traktAccessToken",
  "traktRefreshToken",
  "traktUsername",
  "homeRows.heroSource",
]);

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const texts = (v: unknown, ...keys: string[]) => record(v) && keys.every((k) => typeof v[k] === "string");
const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const named = (v: unknown) => record(v) && number(v.id) && typeof v.name === "string";
/** Letterboxd shows these to a signed-in member only, and Harbor does not sign in. */
const MEMBERS_ONLY = ["letterboxd-diary", "letterboxd-friends", "letterboxd-recommended"];
const publicCatalog = (v: unknown) => typeof v === "string" && !MEMBERS_ONLY.includes(v);
const listOrNone = (v: unknown) => v == null || Array.isArray(v);

/** What an entry of a list must look like; lists not named here hold text. */
const ENTRY: Record<string, (v: unknown) => boolean> = {
  customPlaybackSpeeds: (v) => number(v) && v > 0,
  customSleepMinutes: (v) => number(v) && v > 0,
  animeFavoriteGenres: number,
  customFonts: (v) => texts(v, "id", "name", "dataUrl", "format"),
  customStreamFilters: (v) =>
    texts(v, "id", "name") &&
    ["resolution", "source", "codec", "audio"].every((k) => listOrNone((v as Record<string, unknown>)[k])),
  iptvPlaylists: (v) => texts(v, "id", "name", "url"),
  customLists: (v) => texts(v, "id", "name"),
  webhookRules: (v) =>
    texts(v, "id", "name") &&
    record((v as Record<string, unknown>).trigger) &&
    record((v as Record<string, unknown>).channels),
  "homeRows.customSources": (v) =>
    texts(v, "id", "title") && Array.isArray((v as { folders?: unknown }).folders) && (v as { folders: unknown[] }).folders.every(record),
  "letterboxd.selectedCatalogs": publicCatalog,
  "letterboxd.hiddenCatalogs": publicCatalog,
  "letterboxd.catalogOrder": publicCatalog,
  "letterboxd.listRefs": (v) => texts(v, "id", "name"),
  "customCalendar.trackedPeople": named,
  "customCalendar.genres": named,
  "customCalendar.watchProviders": named,
};

function clean(path: string, value: unknown, fallback: unknown): unknown {
  if (NULL_OR_TEXT.has(path)) return typeof value === "string" ? value : null;
  if (typeof fallback === "number") {
    const n = typeof value === "string" && value.trim() ? Number(value) : value;
    if (!number(n)) return fallback;
    const [min, max] = LIMITS[path as keyof Settings] ?? [-Infinity, Infinity];
    const kept = Math.min(max, Math.max(min, n));
    return WHOLE.has(path) ? Math.round(kept) : kept;
  }
  if (typeof fallback === "string") {
    if (typeof value !== "string") return fallback;
    const choices = path in CHOICES ? Object.keys(CHOICES[path as ChoiceKey]) : null;
    return !choices || choices.includes(value) ? value : fallback;
  }
  if (Array.isArray(fallback)) {
    return Array.isArray(value) ? value.filter(ENTRY[path] ?? ((v) => typeof v === "string")) : fallback;
  }
  if (record(fallback)) {
    const from = record(value) ? value : {};
    const keys = Object.keys(fallback);
    // A group without fields of its own is a list of names: shortcuts, renamed rows, mpv options.
    if (keys.length === 0) {
      return Object.fromEntries(
        Object.entries(from)
          .filter(([, v]) => typeof v === "string" || number(v))
          .map(([k, v]) => [k, String(v)]),
      );
    }
    return Object.fromEntries(keys.map((k) => [k, clean(`${path}.${k}`, from[k], fallback[k])]));
  }
  return typeof value === typeof fallback ? value : fallback;
}

/** Every setting, each one valid. `theme` has checks of its own (see load.ts). */
export function sanitizeSettings(stored: Record<string, unknown>): Settings {
  const out: Record<string, unknown> = {};
  for (const [key, fallback] of Object.entries(DEFAULT)) {
    out[key] = key === "theme" ? stored.theme : clean(key, stored[key], fallback);
  }
  return out as Settings;
}
