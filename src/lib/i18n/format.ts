/**
 * Dates, times and numbers the way the whole interface writes them: Arabic
 * words, the Gregorian calendar and Latin digits, whatever Windows is set to
 * (an Arabic Windows would otherwise give Hijri dates and ٠١٢ digits).
 */
import { languageName as englishName, normalizeLang } from "@/lib/subtitles/language";
import { t } from "./translate";

export const DATE_LOCALE = "ar-SA-u-ca-gregory-nu-latn";

const formats = new Map<string, Intl.DateTimeFormat>();

export function formatDate(value: Date | number | string, options: Intl.DateTimeFormatOptions): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const key = JSON.stringify(options);
  let format = formats.get(key);
  if (!format) formats.set(key, (format = new Intl.DateTimeFormat(DATE_LOCALE, options)));
  return format.format(date);
}

/** Day and month, and the year when it is another one. */
export function shortDate(ms: number, now = Date.now()): string {
  const year = new Date(ms).getFullYear() === new Date(now).getFullYear() ? {} : ({ year: "numeric" } as const);
  return formatDate(ms, { day: "numeric", month: "long", ...year });
}

/** 12345 → "12,345" */
export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

/** How long ago `ts` (milliseconds) was: "قبل 3 ساعات", "أمس". */
export function timeAgo(ts: number | null | undefined, now = Date.now()): string {
  if (!ts) return "";
  const minutes = Math.floor(Math.max(0, now - ts) / 60_000);
  if (minutes < 1) return t("just now");
  if (minutes < 60) return t("{n} minutes ago", { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("{n} hours ago", { n: hours });
  const days = Math.floor(hours / 24);
  if (days === 1) return t("yesterday");
  if (days < 7) return t("{n} days ago", { n: days });
  if (days < 30) return t("{n} weeks ago", { n: Math.floor(days / 7) });
  if (days < 365) return t("{n} months ago", { n: Math.floor(days / 30) });
  return t("{n} years ago", { n: Math.floor(days / 365) });
}

/** 125 → "ساعتين و5 دقائق" */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return t("{n} min", { n: m });
  return m === 0 ? t("{h} hours", { h }) : t("{h} hours {m} min", { h, m });
}

const LENGTH = /^(?:(\d+)\s*h(?:ours?|rs?)?\.?)?\s*(?:(\d+)\s*(?:m(?:in(?:ute)?s?)?\.?)?)?(\s+episodes?)?$/i;

/** A length in minutes, 0 when it does not say one. */
export function runtimeMinutes(raw: string | number | null | undefined): number {
  if (typeof raw === "number") return raw;
  const time = LENGTH.exec(raw?.trim() ?? "");
  return Number(time?.[1] ?? 0) * 60 + Number(time?.[2] ?? 0);
}

/** A length as the catalogs write it ("124 min", "1h 30m", "48 min episodes", "3 seasons"). */
export function runtimeText(raw: string | number | null | undefined): string {
  if (raw == null || raw === "") return "";
  if (typeof raw === "number") return formatDuration(raw);
  const text = raw.trim();
  const seasons = /^(\d+)\s*seasons?$/i.exec(text);
  if (seasons) return t("{n} seasons", { n: Number(seasons[1]) });
  const time = LENGTH.exec(text);
  if (!time || (!time[1] && !time[2])) return raw;
  const length = formatDuration(Number(time[1] ?? 0) * 60 + Number(time[2] ?? 0));
  return time[3] ? t("Episode: {length}", { length }) : length;
}

const names = {
  region: new Intl.DisplayNames("ar", { type: "region", fallback: "none" }),
  language: new Intl.DisplayNames("ar", { type: "language", fallback: "none" }),
};
function nameOf(kind: keyof typeof names, code: string, otherwise: string): string {
  try {
    return names[kind].of(code) ?? t(otherwise);
  } catch {
    return t(otherwise); // no such code
  }
}
/** By its two letters: "EG" → "مصر". */
export const countryName = (code: string, otherwise = code) => nameOf("region", code, otherwise);
/** By its code: "ja" → "اليابانية". */
export const languageName = (code: string, otherwise = code) => nameOf("language", code, otherwise);
/** The language of a sound, a subtitle or a source, which comes as a code or in English: "ara", "en-US", "Japanese". */
export function trackLanguage(lang: string): string {
  const english = englishName(lang);
  return english === lang.toUpperCase() ? languageName(normalizeLang(lang), lang) : t(english);
}
/** "الإنجليزية، العربية" */
export const trackLanguages = (langs: string[]) => [...new Set(langs.map(trackLanguage))].join("، ");

/** "م1 ح4": where an episode belongs, short enough for a card or a list row. */
export function episodeLabel(season: number, episode: number): string {
  return t("S{s} E{e}", { s: season, e: episode });
}

type Numbered = { season: number; episode: number; imdbSeason?: number; imdbEpisode?: number };

/** "4", and "1–2" for a file with two episodes in it. */
export function episodeNumber(e: Numbered, covers?: number[]): string {
  const shift = (e.imdbEpisode ?? e.episode) - e.episode;
  const [first, last] = covers && covers.length > 1 ? [covers[0], covers[covers.length - 1]] : [e.episode, e.episode];
  return first === last ? String(first + shift) : `${first + shift}–${last + shift}`;
}

/** The place of the episode that plays, or of both. */
export const playedEpisodeLabel = (e: Numbered, covers?: number[]): string =>
  t("S{s} E{e}", { s: e.imdbSeason ?? e.season, e: episodeNumber(e, covers) });

/** A shift in seconds with its sign before the number, also in the middle of
 *  Arabic text: "+0.5 ث". */
export function signedSeconds(seconds: number, digits = 1): string {
  const sign = seconds > 0 ? "+" : seconds < 0 ? "\u2212" : "";
  return t("{n}s", { n: `\u2066${sign}${Math.abs(seconds).toFixed(digits)}\u2069` });
}
