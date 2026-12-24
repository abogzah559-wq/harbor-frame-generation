/**
 * Some rows an addon sends are messages to the viewer and not videos: "RD
 * error", "Invalid RealDebrid ApiKey/Token!", "donation needed". None of them is
 * a source. The ones that say why sources are missing are told above the list.
 */
import type { DebridSlug, ParsedStream } from "./types";

export type AddonNotice = {
  addonId: string;
  addonName: string;
  /** badKey and ended: the addon's own key for `service`. */
  reason: "badKey" | "ended" | "error";
  service?: DebridSlug;
  /** How many sources are left out because of it. */
  hides: number;
};

const OTHER_MESSAGE =
  /disabled|use a debrid|debrid provider|donation|join the discord|discord server|not configured|configure (it|the addon)|expired|limit reached|rate limit|no (streams|results) found|unavailable|⛔|🚫|❌|release: ?\d{4}|popularity:|rating: ?[\d.]+ ?\/ ?10|tmdb ?: ?[\d.]|ratings aggregator|watch ?next|sync debrid|retry this title|^\s*subscription\s*$/im;
const KEY = "(?:api[\\s_-]?key|token|credentials|account)";
const BAD_KEY = new RegExp(`\\b(?:invalid|wrong|bad|incorrect|missing)\\b[^\\n]{0,40}\\b${KEY}|\\b${KEY}\\b[^\\n]{0,30}\\b(?:invalid|wrong|incorrect|rejected)|\\bunauthori[sz]ed\\b`, "i");
const ENDED = /\b(?:expired|ended|inactive|no active|not)\b[^\n]{0,30}\b(?:premium|subscription)|\b(?:premium|subscription)\b[^\n]{0,30}\b(?:expired|ended|required|inactive)/i;
/** Alone, in its [sign], or after the name of the addon or a service: a title can have the word too. */
const ERROR = /^\W*error\W*$|\[[^\]]*\berror\]/im;
const FAILED = /⚠|\bfailed to (?:get|fetch|load)\b|access to [^\n]{1,30} is blocked/im;
/** What only the name of a file has. */
const FILE = /\b(?:2160|1080|720|576|480)[pi]\b|\b(?:blu-?ray|web-?(?:dl|rip)|hdtv|dvdrip|[xh]\.?26[45]|hevc|av1)\b|\.(?:mkv|mp4|avi)\b/i;

/** The full names first: the short ones are also ordinary words. */
const SERVICES: Array<[DebridSlug, RegExp, RegExp]> = [
  ["rd", /real[\s_-]?debrid/i, /\bRD\b/],
  ["tb", /torbox/i, /\bTB\b/],
  ["ad", /all[\s_-]?debrid/i, /\bAD\b/],
  ["pm", /premiumize/i, /\bPM\b/],
  ["dl", /debrid[\s_-]?link/i, /\bDL\b/],
];

function serviceIn(text: string): DebridSlug | undefined {
  return (SERVICES.find(([, full]) => full.test(text)) ?? SERVICES.find(([, , short]) => short.test(text)))?.[0];
}

/** What a row says when it is a message; null for a video, "other" for one that is not worth telling. */
function messageOf(s: ParsedStream): AddonNotice | "other" | null {
  if (s.infoHash || s.size != null) return null;
  const text = [s.name, s.title, s.description].filter(Boolean).join("\n");
  const from = { addonId: s.addonUrl ?? s.addonId, addonName: s.addonName, hides: 0 };
  if (!FILE.test(text)) {
    const service = serviceIn(text);
    if (service && ENDED.test(text)) return { ...from, reason: "ended", service };
    if (service && BAD_KEY.test(text)) return { ...from, reason: "badKey", service };
    const failed = (line = "") => FAILED.test(line) || ERROR.test(line) || (/\berror\s*$/im.test(line) && (!!service || line.trim().toLowerCase().startsWith(s.addonName.toLowerCase())));
    if (BAD_KEY.test(text) || failed(s.name) || failed(s.title ?? s.description)) return { ...from, reason: "error", service };
  }
  return OTHER_MESSAGE.test(text) ? "other" : null;
}

/** Parts the videos from the messages. */
export function splitMessages(rows: ParsedStream[]): { videos: ParsedStream[]; notices: AddonNotice[] } {
  const videos: ParsedStream[] = [];
  const notices = new Map<string, AddonNotice>();
  for (const row of rows) {
    const message = messageOf(row);
    if (!message) videos.push(row);
    else if (message !== "other") notices.set(`${message.addonId}|${message.reason}|${message.service}`, message);
  }
  // An addon that has sources all the same did not fail.
  const worked = new Set(videos.map((v) => v.addonUrl ?? v.addonId));
  return { videos, notices: [...notices.values()].filter((n) => n.reason !== "error" || !worked.has(n.addonId)) };
}
