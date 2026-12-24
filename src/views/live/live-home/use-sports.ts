import { useEffect, useState } from "react";
import { fetchSports, sortGames, type SportsGame } from "@/lib/sports/espn";

export function useSports(opts: { enabled: boolean; leagues: string[] }): { games: SportsGame[]; ready: boolean } {
  const { enabled, leagues } = opts;
  const [games, setGames] = useState<SportsGame[]>([]);
  const key = leagues.join(",");
  const [readyFor, setReadyFor] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let done = false;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      if (done) {
        fetchSports(leagues).then((g) => !cancelled && setGames(g)).catch(() => {});
        return;
      }
      // One league can take long to answer: at first, show each as it comes.
      const lists = new Map<string, SportsGame[]>();
      Promise.all(
        leagues.map((league) =>
          fetchSports([league]).then((g) => {
            lists.set(league, g);
            if (!cancelled && g.length > 0) setGames(sortGames(leagues.flatMap((l) => lists.get(l) ?? [])));
          }),
        ),
      )
        .then(() => {
          if (!cancelled) setGames(sortGames(leagues.flatMap((l) => lists.get(l) ?? [])));
        })
        .catch(() => {})
        .finally(() => {
          done = true;
          if (!cancelled) setReadyFor(key);
        });
    };
    tick();
    const timer = window.setInterval(tick, 12_000);
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [enabled, key]);

  return { games, ready: !enabled || readyFor === key };
}
