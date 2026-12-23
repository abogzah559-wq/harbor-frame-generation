/** The sports feed writes everything in English: this is how its short texts are shown. */
import { t } from "@/lib/i18n";
import { getLeagueLabel, LEAGUES, type MatchEvent, type SportsGame, type SportsSide } from "./espn";

export function leagueName(tag: string): string {
  const league = LEAGUES.find((l) => l.tag === tag);
  return league ? getLeagueLabel(league) : tag;
}

const PARTS: Record<string, string> = {
  "1st": "first",
  "2nd": "second",
  "3rd": "third",
  "4th": "fourth",
};

function ordinal(raw: string): string {
  const name = PARTS[raw.toLowerCase()];
  return name ? t(name) : raw.replace(/(st|nd|rd|th)$/i, "");
}

function part(raw: string, kind = "quarter"): string {
  if (/half/i.test(kind)) return t("Half {n}", { n: ordinal(raw) });
  if (/period/i.test(kind)) return t("Period {n}", { n: raw.replace(/\D/g, "") });
  return t("Quarter {n}", { n: ordinal(raw) });
}

const STATUS: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  [/^(ft|final|full time)$/i, () => t("Final")],
  [/^(aet|final\/(ot|\d*ot)|after extra time)$/i, () => t("Final after extra time")],
  [/^(ft-pens|pens|penalties|final\/so)$/i, () => t("Final on penalties")],
  [/^final\/(\d+)$/i, (m) => `${t("Final")} (${m[1]})`],
  [/^(ht|halftime|half time)$/i, () => t("Half-time")],
  [/^(postponed|ppd)$/i, () => t("Postponed")],
  [/^(canceled|cancelled|abandoned)$/i, () => t("Cancelled")],
  [/^(delayed|rain delay|suspended)$/i, () => t("Stopped for now")],
  [/^(tbd|tba|scheduled)$/i, () => t("Upcoming")],
  [/^(ot|overtime|et|extra time)$/i, () => t("Extra time")],
  [/^([\d:.]+) - \d*ot$/i, (m) => `${m[1]} · ${t("Extra time")}`],
  [/^end (?:of )?(\d(?:st|nd|rd|th))(?: (quarter|period|half))?$/i, (m) => t("{part} has ended", { part: part(m[1], m[2]) })],
  [/^([\d:.]+) - (\d(?:st|nd|rd|th))(?: (quarter|period|half))?$/i, (m) => `${m[1]} · ${part(m[2], m[3])}`],
  [/^(\d(?:st|nd|rd|th)) (quarter|period|half)$/i, (m) => part(m[1], m[2])],
  [/^(?:top|mid(?:dle)?|bot(?:tom)?|end) (\d+)\w*$/i, (m) => t("Inning {n}", { n: m[1] })],
  [/^(?:round|r) ?(\d+)\b.*$/i, (m) => t("Round {n}", { n: m[1] })],
];

/** "FT" → "انتهت"; the minute ("63'") and scores stay as they are. */
export function matchStatus(game: Pick<SportsGame, "detail" | "state"> & { league?: string }): string {
  // Hockey has three periods, and its feed often leaves the word out.
  const raw = game.detail.trim().replace(/\d(?:st|nd|rd|th)$/i, (part) => (game.league === "NHL" ? `${part} period` : part));
  for (const [pattern, text] of STATUS) {
    const m = pattern.exec(raw);
    if (m) return text(m);
  }
  if (raw && !/[a-z]{2}/i.test(raw)) return raw;
  return game.state === "in" ? t("Live") : game.state === "post" ? t("Final") : t("Upcoming");
}

/** What a side has scored, "" when the feed gives nothing. Races give a place ("1st"). */
export function sideScore(side: Pick<SportsSide, "score">): string {
  const raw = side.score.trim();
  return /^\d+(st|nd|rd|th)$/.test(raw) ? t("Place {n}", { n: parseInt(raw, 10) }) : raw;
}

/** A fight that ended has a winner and no score. */
export function wonWithoutScore(game: Pick<SportsGame, "state" | "home" | "away">): boolean {
  const none = (side: SportsSide) => !side.score || side.score === "0";
  return game.state === "post" && none(game.home) && none(game.away) && (game.home.winner || game.away.winner);
}

export function matchEventText(event: Pick<MatchEvent, "type" | "text">): string {
  const raw = event.text;
  if (/own goal/i.test(raw)) return t("Own goal");
  if (event.type === "goal") {
    if (/penalty/i.test(raw)) return t("Goal from a penalty");
    if (/header/i.test(raw)) return t("Headed goal");
    if (/free.?kick/i.test(raw)) return t("Goal from a free kick");
    return t("Goal");
  }
  if (event.type === "yellow_card") return t("Yellow card");
  if (event.type === "red_card") return t("Red card");
  if (event.type === "substitution") return t("Substitution");
  if (/kick.?off/i.test(raw)) return t("Kick-off");
  if (/half.?time|end 1st half/i.test(raw)) return t("Half-time");
  if (/start 2nd half|second half begins/i.test(raw)) return t("Second half begins");
  if (/end (regular time|2nd half|match)|full.?time/i.test(raw)) return t("Final");
  if (/penalty.*(missed|saved)/i.test(raw)) return t("Missed penalty");
  if (/var\b/i.test(raw)) return t("Video review");
  return /[a-z]{3}/i.test(raw) || !raw ? t("Match event") : raw;
}

/** "CD-L" → "دفاع": where a football player plays. */
export function playerPosition(raw: string): string {
  const at = raw.toUpperCase();
  if (!at || at === "SUB") return "";
  if (at.startsWith("G")) return t("Goalkeeper");
  if (at.includes("M")) return t("Midfield");
  if (/[DB]/.test(at)) return t("Defence");
  return /[FSWA]/.test(at) ? t("Attack") : raw;
}

/** The feed gives fighters' sizes in feet, inches and pounds. */
export function bodySize(raw: string): string {
  const feet = /^(\d+)'\s*(?:([\d.]+)"?)?$/.exec(raw.trim());
  if (feet) return t("{n} cm", { n: Math.round((Number(feet[1]) * 12 + Number(feet[2] ?? 0)) * 2.54) });
  const inches = /^([\d.]+)"$/.exec(raw.trim());
  if (inches) return t("{n} cm", { n: Math.round(Number(inches[1]) * 2.54) });
  const pounds = /^([\d.]+)\s*lbs?\.?$/i.exec(raw.trim());
  if (pounds) return t("{n} kg", { n: Math.round(Number(pounds[1]) * 0.4536) });
  return raw;
}
