/** The sports feed names every team in English: here they get their Arabic names. */
import { keptArabic, translateOnce } from "@/lib/arabic-text";
import type { LeagueDef, SportsGame } from "./espn";
import { TEAM_NAMES } from "./team-names";

/** "Al-Hilal SC", "Al Hilal" and "AL HILAL" are one team. */
function plain(name: string): string {
  const words = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.filter((w) => !/^(fc|cf|sc|afc|ac|as|fk|sv)$/.test(w)).join(" ");
}

let teams: Map<string, string> | null = null;

/** How people write the name of a known club or national team. */
export function teamName(name: string): string | undefined {
  teams ??= new Map(Object.entries(TEAM_NAMES).map(([english, arabic]) => [plain(english), arabic]));
  return teams.get(plain(name));
}

/** Sports of people: a translator takes some of their names for words, so they
 *  keep the name they have. */
const PEOPLE = new Set(["combat", "motorsport", "tennis", "golf"]);
/** So do colleges: "Duke Blue Devils" comes out as devils in blue. */
const COLLEGES = new Set(["NCAAB", "NCAAF"]);
const WAIT_MS = 1500;

const arabic = (name: string) => teamName(name) ?? keptArabic(name) ?? name;

/**
 * The games with the Arabic names of their teams. A name that is not in the
 * table is asked for once and kept. Games do not wait long for it: it is there
 * the next time they are read.
 */
export async function withArabicNames<T extends SportsGame>(games: T[], league: LeagueDef): Promise<T[]> {
  if (PEOPLE.has(league.group) || COLLEGES.has(league.key)) return games;
  const names = new Set(games.flatMap((g) => [g.home.name, g.away.name]));
  const missing = [...names].filter((name) => name && !teamName(name) && !keptArabic(name));
  if (missing.length > 0) {
    await Promise.race([Promise.all(missing.map(translateOnce)), new Promise((r) => setTimeout(r, WAIT_MS))]);
  }
  return games.map((g) => ({ ...g, home: { ...g.home, name: arabic(g.home.name) }, away: { ...g.away, name: arabic(g.away.name) } }));
}
