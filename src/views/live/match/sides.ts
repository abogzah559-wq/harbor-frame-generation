import type { MatchEvent, MatchPlayer, SportsMatchDetail } from "@/lib/sports/espn";

export type Side = "home" | "away";

/** The player an event is about. The feed names them in full or by the last name,
 *  or only inside the sentence of the event. */
export function eventPlayer(roster: MatchPlayer[], event: MatchEvent): MatchPlayer | null {
  const last = (p: MatchPlayer) => p.name.toLowerCase().split(" ").pop() ?? "";
  const name = event.participantName?.toLowerCase();
  if (name) {
    const hit =
      roster.find((p) => p.name.toLowerCase() === name) ??
      roster.find((p) => p.name.toLowerCase().includes(name) || (last(p) && name.includes(last(p))));
    if (hit) return hit;
  }
  const text = event.text.toLowerCase();
  return roster.find((p) => last(p).length > 2 && text.includes(last(p))) ?? null;
}

/** Whose event it is; null: the whole match's ("Halftime"), or nobody can tell. */
export function eventSide(detail: SportsMatchDetail, event: MatchEvent): Side | null {
  if (event.teamId && event.teamId === detail.homeTeamId) return "home";
  if (event.teamId && event.teamId === detail.awayTeamId) return "away";
  if (event.type === "other" && !event.participantName) return null;
  if (eventPlayer(detail.homeRoster, event)) return "home";
  return eventPlayer(detail.awayRoster, event) ? "away" : null;
}
