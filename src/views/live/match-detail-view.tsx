import { ArrowLeft, CalendarX2, ListOrdered, RotateCcw, Shirt, WifiOff, ChartNoAxesColumn } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { fetchMatchSummary, type SportsGame, type SportsMatchDetail } from "@/lib/sports/espn";
import { layoutHasGlobalBack } from "@/lib/theme";
import { useView } from "@/lib/view";
import { FightersTab } from "./match/fighters";
import { LineupsTab } from "./match/lineups";
import { Scoreboard } from "./match/scoreboard";
import { StatsPanel, StatsTab } from "./match/stats";
import { Timeline } from "./match/timeline";

type Tab = "summary" | "lineups" | "stats" | "profile";

/** The card the page was opened from can be older than what the feed says now. */
function newest(game: SportsGame, detail: SportsMatchDetail | null): SportsGame {
  if (!detail) return game;
  const side = (was: SportsGame["home"], is: SportsGame["home"]) => ({
    ...was,
    name: was.name || is.name,
    logo: was.logo || is.logo,
    score: is.score || was.score,
    winner: is.winner || was.winner,
  });
  return {
    ...game,
    state: detail.state,
    detail: detail.detail || game.detail,
    startMs: game.startMs || detail.startMs,
    home: side(game.home, detail.home),
    away: side(game.away, detail.away),
  };
}

export function MatchDetailView({ game }: { game: SportsGame }) {
  const t = useT();
  const { goBack } = useView();
  const [detail, setDetail] = useState<SportsMatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const isCombat = game.id.includes("|") || game.league === "UFC";
  const tabs: readonly Tab[] = isCombat ? ["profile", "stats", "summary"] : ["summary", "lineups", "stats"];
  const [tab, setTab] = useState<Tab>(tabs[0]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchMatchSummary(game.league, game.id)
      .catch(() => null)
      .then((res) => {
        if (!active) return;
        if (res) setDetail(res);
        setLoading(false);
      });
    return () => { active = false; };
  }, [game, attempt]);

  return (
    <main className="relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-canvas px-gutter pb-16 pt-24 lg:pt-[clamp(96px,10.4vh,128px)]">
      {!layoutHasGlobalBack() && (
        <button onClick={goBack} aria-label={t("Back")} className="btn btn-icon mb-4">
          <ArrowLeft size={20} className="dir-icon" />
        </button>
      )}
      <Scoreboard game={newest(game, detail)} detail={detail} />

      <div role="tablist" className="mt-[clamp(16px,3vh,32px)] flex gap-8 border-b border-edge-soft">
        {tabs.map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`relative -mb-px pb-3 pt-2 text-field font-semibold transition-colors ${tab === id ? "text-ink" : "text-ink-muted hover:text-ink"}`}
          >
            {t(id)}
            <span className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-ink transition-opacity ${tab === id ? "opacity-100" : "opacity-0"}`} />
          </button>
        ))}
      </div>

      <div className="pt-[clamp(12px,3vh,32px)]">
        {loading && !detail ? (
          <div aria-hidden className="flex flex-col gap-3">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg bg-elevated" style={{ animationDelay: `${i * 90}ms` }} />
            ))}
          </div>
        ) : !detail ? (
          <div className="empty-state min-h-0! py-0!">
            <WifiOff />
            <h2>{t("Couldn't load the match details")}</h2>
            <p>{t("The sports service did not answer. Check your connection, then try again.")}</p>
            <button onClick={() => setAttempt((n) => n + 1)} className="btn btn-primary mt-2">
              <RotateCcw size={18} />
              {t("Retry")}
            </button>
          </div>
        ) : (
          <MatchTab key={tab} tab={tab} detail={detail} onAllStats={() => setTab("stats")} />
        )}
      </div>
    </main>
  );
}

function MatchTab({ tab, detail, onAllStats }: { tab: Tab; detail: SportsMatchDetail; onAllStats: () => void }) {
  const t = useT();
  if (tab === "lineups")
    return detail.homeRoster.length || detail.awayRoster.length ? (
      <LineupsTab detail={detail} />
    ) : (
      <Nothing icon={<Shirt />} title={t("Lineups not available yet.")} />
    );
  if (tab === "stats")
    return detail.allStats.length ? <StatsTab detail={detail} /> : <Nothing icon={<ChartNoAxesColumn />} title={t("Statistics not available yet.")} />;
  if (tab === "profile")
    return detail.homeProfile && detail.awayProfile ? (
      <FightersTab detail={detail} home={detail.homeProfile} away={detail.awayProfile} />
    ) : (
      <Nothing icon={<CalendarX2 />} title={t("Profile details not available.")} />
    );
  if (!detail.events.length) return <Nothing icon={<ListOrdered />} title={t("No events available yet.")} />;
  if (!detail.allStats.length) return <div className="mx-auto max-w-[1200px]"><Timeline detail={detail} /></div>;
  // As many figures as fill the height of the events beside them.
  const shown = Math.max(6, Math.round(detail.events.length * 1.1) - 2);
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Timeline detail={detail} />
      <StatsPanel detail={detail} rows={detail.allStats.slice(0, shown)}>
        {detail.allStats.length > shown && (
          <button onClick={onAllStats} className="btn mt-1 self-center">
            {t("All statistics")}
          </button>
        )}
      </StatsPanel>
    </div>
  );
}

function Nothing({ icon, title }: { icon: ReactNode; title: string }) {
  const t = useT();
  return (
    <div className="empty-state min-h-0! py-0!">
      {icon}
      <h2>{title}</h2>
      <p>{t("The match details show up here once the feed has them.")}</p>
    </div>
  );
}
