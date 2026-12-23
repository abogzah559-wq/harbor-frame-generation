import { describe, expect, it, vi } from "vitest";
import { matchEventText, matchStatus, leagueName, bodySize } from "@/lib/sports/arabic";
import { LEAGUES } from "@/lib/sports/espn";
import { errorText } from "./errors";
import { formatDate, formatDuration, runtimeText, timeAgo } from "./format";
import { fillPlurals } from "./plural";
import { characterText, roleText } from "./roles";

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

describe("text that services write in English", () => {
  it("says errors in Arabic, whatever they are", () => {
    for (const raw of ["TypeError: Failed to fetch", "HTTP 503", "HTTP 401", "os error 112", "request timed out", "no idea what this is", ""]) {
      expect(errorText(new Error(raw))).toMatch(ARABIC);
      expect(errorText(new Error(raw))).not.toMatch(ENGLISH);
    }
  });

  it("translates the job and the notes on a character, not the name", () => {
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
