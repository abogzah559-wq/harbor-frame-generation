import { ArrowDown, ArrowUp } from "lucide-react";
import { useT } from "@/lib/i18n";
import { playerPosition } from "@/lib/sports/arabic";
import { LEAGUES, type MatchPlayer, type SportsMatchDetail, type SportsSide } from "@/lib/sports/espn";
import { TeamCrest } from "../live-home/sports/team-crest";
import { BallIcon, CardMark } from "./event-mark";

const isFootball = (tag: string) => LEAGUES.find((l) => l.tag === tag)?.group === "soccer";

export function LineupsTab({ detail }: { detail: SportsMatchDetail }) {
  const football = isFootball(detail.league);
  const drawn = football && [detail.homeRoster, detail.awayRoster].some((r) => r.some((p) => p.starter));
  return (
    <div className={`grid items-start gap-6 lg:grid-cols-2 ${drawn ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)_minmax(0,1fr)]" : ""}`}>
      {drawn && (
        <div className="lg:col-span-2 xl:sticky xl:-top-2 xl:order-2 xl:col-span-1">
          <Pitch detail={detail} />
        </div>
      )}
      <Roster team={detail.home} players={detail.homeRoster} formation={detail.homeFormation} football={football} className="xl:order-1" />
      <Roster team={detail.away} players={detail.awayRoster} formation={detail.awayFormation} football={football} className="xl:order-3" />
    </div>
  );
}

function Roster({
  team,
  players,
  formation,
  football,
  className,
}: {
  team: SportsSide;
  players: MatchPlayer[];
  formation?: string;
  football: boolean;
  className: string;
}) {
  const t = useT();
  const starters = players.filter((p) => p.starter);
  const others = players.filter((p) => !p.starter);
  return (
    <section className={`flex flex-col gap-4 rounded-xl border border-edge-soft bg-surface p-4 2xl:p-5 ${className}`}>
      <div className="flex items-center gap-3 border-b border-edge-soft pb-4">
        <TeamCrest side={team} className="h-9 w-9" letter="text-body" />
        <h3 data-no-translate className="min-w-0 flex-1 truncate text-subtitle font-bold text-ink">{team.name}</h3>
        {formation && <span dir="ltr" className="shrink-0 rounded-full bg-raised px-3 py-1 text-body font-semibold text-ink-muted">{formation}</span>}
      </div>
      {starters.length > 0 && <Players title={others.length > 0 ? t("Starting line-up") : t("Full Roster")} players={starters} football={football} />}
      {others.length > 0 && <Players title={starters.length > 0 ? t("Substitutes") : t("Full Roster")} players={others} football={football} />}
    </section>
  );
}

function Players({ title, players, football }: { title: string; players: MatchPlayer[]; football: boolean }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-body font-semibold text-ink-subtle">{title}</h4>
      <ul className="flex flex-col">
        {players.map((p, i) => (
          <li key={p.id || i} className="flex min-h-9 items-center gap-2 text-label 2xl:gap-3">
            <span className="w-6 shrink-0 text-center font-semibold text-ink-subtle">{p.jersey || "–"}</span>
            <span data-no-translate dir="auto" className={`min-w-0 truncate ${p.starter ? "font-semibold text-ink" : "text-ink-muted"}`}>{p.name}</span>
            <span className="flex shrink-0 items-center gap-1.5 text-ink-muted">
              {p.goals > 0 && <span title={t("Scored")} className="flex items-center gap-1 text-caption font-bold text-ink"><BallIcon size={15} />{p.goals > 1 && p.goals}</span>}
              {p.yellowCards > 0 && <CardMark type="yellow_card" />}
              {p.redCards > 0 && <CardMark type="red_card" />}
              {p.substitutedIn && <span title={t("Came on")}><ArrowUp size={15} className="text-success" /></span>}
              {p.substitutedOut && <span title={t("Went off")}><ArrowDown size={15} className="text-danger" /></span>}
            </span>
            <span className="ms-auto shrink-0 text-body text-ink-subtle">{football ? playerPosition(p.position) : p.position}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The keeper, then each line up to the attack. */
function linesOf(roster: MatchPlayer[], formation?: string): MatchPlayer[][] {
  const starters = roster.filter((p) => p.starter).slice(0, 11);
  const keeper = starters.find((p) => p.position.toUpperCase().includes("G")) ?? starters[0];
  if (!keeper) return [];
  const field = starters.filter((p) => p !== keeper);
  const counts = (formation ?? "").split("-").map(Number).filter((n) => n > 0);
  const lines: MatchPlayer[][] = [[keeper]];
  if (counts.length > 0) {
    let from = 0;
    for (const n of counts) {
      lines.push(field.slice(from, from + n));
      from += n;
    }
    if (from < field.length) lines[lines.length - 1].push(...field.slice(from));
  } else {
    const at = (letters: RegExp) => field.filter((p) => letters.test(p.position.toUpperCase()));
    const defence = at(/D/);
    const attack = at(/[FAS]/).filter((p) => !defence.includes(p));
    lines.push(defence, field.filter((p) => !defence.includes(p) && !attack.includes(p)), attack);
  }
  return lines.filter((line) => line.length > 0);
}

/** One whole field: the home team from its goal to the middle, the guests facing it. */
function Pitch({ detail }: { detail: SportsMatchDetail }) {
  const home = linesOf(detail.homeRoster, detail.homeFormation);
  const away = linesOf(detail.awayRoster, detail.awayFormation).reverse();
  return (
    <div className="relative aspect-[105/72] w-full overflow-hidden rounded-xl border border-edge-soft bg-[color-mix(in_oklab,var(--color-success)_24%,var(--color-canvas))]">
      <svg viewBox="0 0 1050 720" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="3" className="absolute inset-0 h-full w-full text-ink/20" aria-hidden>
        <rect x="24" y="24" width="1002" height="672" rx="4" />
        <path d="M525 24v672M24 190h150v340H24M1026 190H876v340h150M24 280h56v160H24M1026 280h-56v160h56" />
        <circle cx="525" cy="360" r="88" />
      </svg>
      <div className="absolute inset-0 grid grid-cols-2 px-[3%] py-[3%]">
        <Half lines={home} tone="bg-ink text-canvas" />
        <Half lines={away} tone="bg-accent text-canvas" />
      </div>
    </div>
  );
}

function Half({ lines, tone }: { lines: MatchPlayer[][]; tone: string }) {
  return (
    <div className="flex h-full min-w-0">
      {lines.map((line, i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-around">
          {line.map((p, j) => (
            <div key={p.id || j} className="flex w-full min-w-0 flex-col items-center gap-1">
              <span className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-label font-bold 2xl:h-12 2xl:w-12 2xl:text-subtitle ${tone}`}>
                {p.image ? <img src={p.image} alt="" draggable={false} className="h-full w-full object-cover" /> : p.jersey || "–"}
              </span>
              <span data-no-translate dir="auto" className="max-w-[120%] truncate rounded-sm bg-canvas/70 px-1 text-micro font-semibold text-ink 2xl:text-caption">
                {p.name.split(" ").pop()}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
