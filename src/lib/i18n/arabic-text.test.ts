import { describe, expect, it, vi } from "vitest";
import { calendarToMeta, normalizeName } from "@/views/calendar/utils";
import { matchEventText, matchStatus, leagueName, bodySize } from "@/lib/sports/arabic";
import { LEAGUES } from "@/lib/sports/espn";
import { errorText } from "./errors";
import { formatDate, formatDuration, runtimeText, timeAgo } from "./format";
import { fillAgreement, fillPlurals } from "./plural";
import { characterText, roleText } from "./roles";
import { t } from "./translate";

vi.mock("@/lib/diag-log", () => ({ diag: () => {} }));

const ARABIC = /[\u0600-\u06ff]/;
const ENGLISH = /[A-Za-z]{3,}/;

describe("counted nouns", () => {
  const text = (n: number) => fillPlurals("{n|حلقة وحدة|حلقتين|# حلقات|# حلقة}", { n });

  it("uses the four shapes of Arabic", () => {
    expect([1, 2, 3, 10, 11, 100, 103, 111].map(text)).toEqual([
      "حلقة وحدة", "حلقتين", "3 حلقات", "10 حلقات", "11 حلقة", "100 حلقة", "103 حلقات", "111 حلقة",
    ]);
  });
});

describe("kinds beside a plural", () => {
  it("describes films as a she, and leaves nouns and names alone", () => {
    const films = (genre: string) => fillAgreement("أفلام {genre+ة} جديدة", { genre });
    expect(["وثائقي", "عائلي", "رعب", "خيال علمي", "إيتشي"].map(films)).toEqual([
      "أفلام وثائقية جديدة", "أفلام عائلية جديدة", "أفلام رعب جديدة", "أفلام خيال علمي جديدة", "أفلام إيتشي جديدة",
    ]);
    expect(t("New {genre} Series", { genre: t("Documentary") })).toBe("مسلسلات وثائقية جديدة");
  });
});

describe("dates and lengths", () => {
  it("names the month in Arabic, with the Gregorian calendar and Latin digits", () => {
    const text = formatDate(new Date(2026, 11, 5), { month: "long", year: "numeric" });
    expect(text).toMatch(ARABIC);
    expect(text).toContain("2026");
    expect(text).not.toMatch(ENGLISH);
  });

  it("says how long ago, and how long", () => {
    const now = Date.UTC(2026, 0, 10);
    for (const ago of [10_000, 5 * 60_000, 3 * 3_600_000, 26 * 3_600_000, 5 * 86_400_000]) {
      expect(timeAgo(now - ago, now)).toMatch(ARABIC);
      expect(timeAgo(now - ago, now)).not.toMatch(ENGLISH);
    }
    for (const text of [formatDuration(45), formatDuration(60), formatDuration(150), runtimeText("124 min"), runtimeText("1h 30m"), runtimeText("3 seasons")]) {
      expect(text).toMatch(ARABIC);
      expect(text).not.toMatch(ENGLISH);
    }
  });
});

describe("what is only for the viewer stays out of the data", () => {
  const item = { id: "tt1:premiere", imdbId: "tt1", type: "tv", name: `Severance (${t("premiere")})`, show: "Severance", releaseDate: "2026-01-01", overview: "" };

  it("opens a premiere from the calendar under its own name", () => {
    expect(calendarToMeta(item as Parameters<typeof calendarToMeta>[0]).name).toBe("Severance");
    expect(normalizeName("المؤسس: عثمان")).not.toBe(normalizeName("قيامة أرطغرل"));
  });

  it("keeps the length of a film readable as a number", () => {
    const providers = import.meta.glob<string>("../providers/**/*-details.ts", { query: "?raw", import: "default", eager: true });
    expect(Object.keys(providers).length).toBeGreaterThan(1);
    for (const source of Object.values(providers)) expect(source).not.toContain("formatDuration");
    expect(runtimeText("125 min")).toBe(formatDuration(125));
  });

  it("knows only its own words", () => {
    expect(t("constructor")).toBe("constructor");
  });
});

describe("text that services write in English", () => {
  it("says errors in Arabic, whatever they are", () => {
    for (const raw of ["TypeError: Failed to fetch", "HTTP 503", "HTTP 401", "os error 112", "request timed out", "no idea what this is", ""]) {
      expect(errorText(new Error(raw))).toMatch(ARABIC);
      expect(errorText(new Error(raw))).not.toMatch(ENGLISH);
    }
  });

  it("leaves a message that is Arabic already, and does not mistake an Arabic folder for one", () => {
    expect(errorText("ما لقينا الملف.")).toBe("ما لقينا الملف.");
    for (const raw of ["C:\\Users\\أحمد\\film.mkv: Access is denied. (os error 5)", 'could not open "/home/أحمد/a.srt"', "/mnt/أفلام/a.mkv: No such file"]) {
      expect(errorText(raw)).not.toMatch(ENGLISH);
      expect(errorText(raw)).not.toContain("os error");
      expect(errorText(raw)).toMatch(ARABIC);
    }
    expect(errorText("Server response was not an M3U playlist. Got: <html>")).toContain("الرابط");
  });

  it("translates the job and the notes on a character, not the name", () => {
    expect(characterText("Self-Defense Instructor")).toBe("Self-Defense Instructor");
    expect(characterText("Self")).not.toMatch(ENGLISH);
    expect(characterText("Woody (voice)")).toMatch(/^Woody \([\u0600-\u06ff ]+\)$/);
    expect(characterText("Self - Host")).not.toMatch(ENGLISH);
    expect(characterText("The Ghost Host")).toBe("The Ghost Host");
    expect(roleText({ job: "Director" })).toBe("المخرج");
  });

  it("translates the state and the events of a match, and keeps the minute", () => {
    expect(matchStatus({ detail: "63'", state: "in" })).toBe("63'");
    for (const [detail, state] of [["FT", "post"], ["HT", "in"], ["Final/OT", "post"], ["4:12 - 3rd", "in"], ["Top 7th", "in"], ["PPD", "pre"], ["whatever", "pre"]] as const) {
      expect(matchStatus({ detail, state })).toMatch(ARABIC);
      expect(matchStatus({ detail, state })).not.toMatch(ENGLISH);
    }
    expect(matchStatus({ detail: "12:00 - 2OT", state: "in" })).toBe("12:00 · وقت إضافي");
    expect(matchStatus({ detail: "5:12 - 2nd Half", state: "in" })).toBe("5:12 · الشوط الثاني");
    expect(matchStatus({ detail: "End of 1st Half", state: "in" })).toBe("نهاية الشوط الأول");
    expect(matchStatus({ detail: "4:12 - 3rd", state: "in", league: "NHL" })).toBe("4:12 · الفترة 3");
    for (const event of [{ type: "goal", text: "Goal - Header" }, { type: "other", text: "Kickoff" }, { type: "other", text: "Something New" }] as Parameters<typeof matchEventText>[0][]) {
      expect(matchEventText(event)).not.toMatch(ENGLISH);
    }
    // Leagues known everywhere by their letters (NBA, UFC) keep them.
    const named = LEAGUES.map((l) => leagueName(l.tag)).filter((name) => !/^[A-Z0-9 /]{2,9}$/.test(name));
    expect(named.length).toBeGreaterThan(10);
    for (const name of named) expect(name).toMatch(ARABIC);
    expect(bodySize(`6' 2"`)).toContain("188");
  });
});
