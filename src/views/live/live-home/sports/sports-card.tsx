import { useT, formatDate } from "@/lib/i18n";
import type { SportsGame, SportsSide } from "@/lib/sports/espn";
import { leagueName, matchStatus, sideScore, wonWithoutScore } from "@/lib/sports/arabic";
import { LiveBadge } from "../../live-badge";
import { OwnText } from "../../own-text";
import { fmtClock } from "../now-format";
import { SportsHoverPreview } from "./sports-hover-preview";
import { TeamCrest } from "./team-crest";
import { FitText } from "@/components/fit-text";

function startLabel(
  ms: number,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  if (!ms || isNaN(ms)) return t("TBD");
  const d = new Date(ms);
  const now = new Date();
  const time = fmtClock(ms);
  if (d.toDateString() === now.toDateString()) return time;
  const dateStr = formatDate(d, { month: "short", day: "numeric" });
  return `${dateStr} ${time}`;
}

export function SportsCard({ game, onSelect }: { game: SportsGame; onSelect: (g: SportsGame) => void }) {
  return (
    <SportsHoverPreview game={game} onSelect={() => onSelect(game)}>
      <button
        type="button"
        className="flex h-36 w-full flex-col justify-between rounded-xl border border-edge-soft bg-elevated p-4 text-start transition-colors duration-150 hover:border-edge hover:bg-raised"
      >
        <span className="flex w-full items-center justify-between gap-3">
          <Status game={game} />
          <FitText className="text-body font-medium text-ink-muted">{leagueName(game.league)}</FitText>
        </span>
        <SideRow game={game} side={game.home} other={game.away} />
        <SideRow game={game} side={game.away} other={game.home} />
      </button>
    </SportsHoverPreview>
  );
}

function SideRow({ game, side, other }: { game: SportsGame; side: SportsSide; other: SportsSide }) {
  const t = useT();
  const lost = game.state === "post" && other.winner && !side.winner;
  return (
    <span className="flex w-full items-center gap-3">
      <TeamCrest side={side} className="h-7 w-7" letter="text-micro" />
      <OwnText className={`flex-1 text-field font-semibold ${lost ? "text-ink-muted" : "text-ink"}`}>
        {side.name || side.abbr}
      </OwnText>
      {wonWithoutScore(game) ? (
        side.winner && <span className="shrink-0 rounded-full bg-ink px-2.5 text-caption font-bold text-canvas">{t("WIN")}</span>
      ) : (
        game.state !== "pre" && (
          <span className={`shrink-0 text-heading font-bold leading-none ${lost ? "text-ink-muted" : "text-ink"}`}>
            {sideScore(side) || "0"}
          </span>
        )
      )}
    </span>
  );
}

function Status({ game }: { game: SportsGame }) {
  const t = useT();
  if (game.state === "in") return <LiveBadge text={matchStatus(game)} />;
  return (
    <span className={`flex h-6 items-center text-body font-semibold ${game.state === "post" ? "text-ink-muted" : "text-ink"}`}>
      {game.state === "pre" && game.startMs ? startLabel(game.startMs, t) : matchStatus(game)}
    </span>
  );
}
