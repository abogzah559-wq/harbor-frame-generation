import { beforeEach, expect, it, vi } from "vitest";

const asked: string[] = [];
let translate: (name: string) => Promise<string | null>;
const kept = new Map<string, string>();
vi.mock("@/lib/arabic-text", () => ({
  keptArabic: (name: string) => kept.get(name),
  translateOnce: async (name: string) => {
    asked.push(name);
    const arabic = await translate(name);
    if (arabic) kept.set(name, arabic);
  },
}));
const answers = new Map<string, unknown>();
vi.mock("@/lib/safe-fetch", () => ({
  safeFetch: async (url: string) => {
    const hit = [...answers].find(([part]) => url.includes(part));
    return { ok: !!hit, json: async () => hit?.[1] };
  },
}));
const { fetchMatchSummary, fetchSports } = await import("./espn");
const { teamName } = await import("./names");

const board = (home: object, away: object) => ({ events: [{ id: "1", date: "2026-12-24T18:00Z", competitions: [{ id: "1", status: { type: { state: "in" } }, competitors: [home, away] }] }] });
const club = (homeAway: string, displayName: string, abbreviation: string) => ({ homeAway, score: "1", team: { displayName, abbreviation } });
const driver = (order: number, displayName: string, shortName: string) => ({ type: "athlete", order, athlete: { displayName, shortName } });

beforeEach(() => {
  asked.length = 0;
  kept.clear();
  answers.clear();
  translate = async (name) => `ع:${name}`;
});

it("knows a team by every way its name is written", () => {
  for (const name of ["Al Hilal", "Al-Hilal", "Al Hilal SC", "AL HILAL"]) expect(teamName(name)).toBe("الهلال");
  expect(teamName("Atlético Madrid")).toBe("أتلتيكو مدريد");
  expect(teamName("Los Angeles Lakers")).toBe("لوس أنجلوس ليكرز");
  expect(teamName("Türkiye")).toBe("تركيا");
  expect(teamName("Some Village FC")).toBeUndefined();
});

it("a known team is named without asking anybody and keeps its abbreviation", async () => {
  answers.set("eng.1/scoreboard", board(club("home", "Liverpool", "LIV"), club("away", "AFC Bournemouth", "BOU")));
  const [game] = await fetchSports(["EPL"]);
  expect([game.home.name, game.home.abbr, game.away.name, game.away.abbr]).toEqual(["ليفربول", "LIV", "بورنموث", "BOU"]);
  expect(asked).toEqual([]);
});

it("another team is asked for once, and is there the next time", async () => {
  answers.set("esp.1/scoreboard", board(club("home", "Barcelona", "BAR"), club("away", "New Village", "NEV")));
  const [match] = await fetchSports(["LALIGA"]);
  expect([match.home.name, match.away.name, match.away.abbr]).toEqual(["برشلونة", "ع:New Village", "NEV"]);
  answers.set("esp.1/summary", { header: { competitions: [{ competitors: [club("home", "Barcelona", "BAR"), club("away", "New Village", "NEV")] }] } });
  expect((await fetchMatchSummary("ESP", "1"))?.away.name).toBe("ع:New Village");
  expect(asked).toEqual(["New Village"]);
});

it("games do not wait for a translator that does not answer, and keep the name they have", async () => {
  vi.useFakeTimers();
  translate = () => new Promise(() => {});
  answers.set("ita.1/scoreboard", board(club("home", "New Village", "NEV"), club("away", "Juventus", "JUV")));
  const games = fetchSports(["SERIEA"]);
  await vi.advanceTimersByTimeAsync(2000);
  vi.useRealTimers();
  expect((await games).map((g) => [g.home.name, g.away.name])).toEqual([["New Village", "يوفنتوس"]]);
});

it("people and colleges keep their own name", async () => {
  answers.set("mens-college-basketball/scoreboard", board(club("home", "Duke Blue Devils", "DUKE"), club("away", "Kansas Jayhawks", "KU")));
  answers.set("racing/f1/scoreboard", board(driver(1, "Max Verstappen", "M. Verstappen"), driver(2, "Lando Norris", "L. Norris")));
  const [game] = await fetchSports(["NCAAB"]);
  const [race] = await fetchSports(["F1"]);
  expect([game.home.name, race.home.name]).toEqual(["Duke Blue Devils", "Max Verstappen"]);
  expect(asked).toEqual([]);
});

it("the page of a match has the same names", async () => {
  answers.set("eng.1/summary", { header: { competitions: [{ status: { type: { state: "post" } }, competitors: [club("home", "Arsenal", "ARS"), club("away", "Chelsea", "CHE")] }] } });
  const detail = await fetchMatchSummary("EPL", "7");
  expect([detail?.home.name, detail?.away.name, detail?.league]).toEqual(["أرسنال", "تشيلسي", "EPL"]);
});
