import { ArrowDown, ArrowUp } from "lucide-react";
import { useT } from "@/lib/i18n";
import { playerPosition } from "@/lib/sports/arabic";
import { LEAGUES, type MatchPlayer, type SportsMatchDetail, type SportsSide } from "@/lib/sports/espn";
import { TeamCrest } from "../live-home/sports/team-crest";
import { BallIcon, CardMark } from "./event-mark";
import { FitText } from "@/components/fit-text";
import { PictureOr } from "@/components/picture-or";

const isFootball = (tag: string) => LEAGUES.find((l) => l.tag === tag)?.group === "soccer";

export function LineupsTab({ detail }: { detail: SportsMatchDetail }) {
  const football = isFootball(detail.league);
  const drawn = football && [detail.homeRoster, detail.awayRoster].some((r) => r.some((p) => p.starter));
  return (
    <div className={`grid gap-6 lg:grid-cols-2 ${drawn ? "xl:grid-cols-[minmax(0,1fr)_minmax(480px,30%)_minmax(0,1fr)]" : ""}`}>
      {drawn && (
        <div className="lg:col-span-2 xl:order-2 xl:col-span-1">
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
        <FitText as="h3" data-no-translate className="min-w-0 flex-1 text-subtitle font-bold text-ink">{team.name}</FitText>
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
          <li key={p.id || i} className="flex min-h-9 items-center gap-2 text-label 2xl:gap-3 min-[144rem]:min-h-11 min-[144rem]:text-field">
            <span className="w-6 shrink-0 text-center font-semibold text-ink-subtle">{p.jersey || "–"}</span>
            <FitText data-no-translate className={`min-w-0 ${p.starter ? "font-semibold text-ink" : "text-ink-muted"}`}>{p.name}</FitText>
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

/** One whole field, as high as the lists beside it: the home team from its goal at the
 *  top to the middle, the guests facing it. */
function Pitch({ detail }: { detail: SportsMatchDetail }) {
  return (
    <div
      dir="ltr"
      className="relative mx-auto flex aspect-[72/105] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-edge-soft bg-[color-mix(in_oklab,var(--color-success)_24%,var(--color-canvas))] px-[3%] py-[2%] xl:sticky xl:top-20 xl:aspect-auto xl:h-full xl:max-h-[920px] xl:max-w-none"
    >
      <svg viewBox="0 0 720 1050" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="3" className="absolute inset-0 h-full w-full text-ink/20" aria-hidden>
        <rect x="24" y="24" width="672" height="1002" rx="4" vectorEffect="non-scaling-stroke" />
        <path d="M24 525h672M190 24v150h340V24M190 1026V876h340v150M280 24v56h160V24M280 1026v-56h160v56" vectorEffect="non-scaling-stroke" />
      </svg>
      <span aria-hidden className="absolute left-1/2 top-1/2 aspect-square w-1/4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-ink/20" />
      <Half lines={linesOf(detail.homeRoster, detail.homeFormation)} tone="bg-ink text-canvas" />
      <Half lines={linesOf(detail.awayRoster, detail.awayFormation)} tone="bg-accent text-canvas" facingUp />
    </div>
  );
}

function Half({ lines, tone, facingUp = false }: { lines: MatchPlayer[][]; tone: string; facingUp?: boolean }) {
  return (
    <div className={`relative flex min-h-0 flex-1 ${facingUp ? "flex-col-reverse" : "flex-col"}`}>
      {lines.map((line, i) => (
        <div key={i} className={`flex min-h-0 flex-1 items-center ${facingUp ? "flex-row-reverse" : ""}`}>
          {line.map((p, j) => (
            <div key={p.id || j} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className={`relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full text-label font-bold min-[144rem]:h-12 min-[144rem]:w-12 min-[144rem]:text-subtitle ${tone}`}>
                <PictureOr src={p.image}>{p.jersey || "–"}</PictureOr>
              </span>
              <span className="max-w-full rounded-sm bg-canvas/70 px-1">
                <FitText data-no-translate className="text-micro font-semibold text-ink min-[2000px]:text-caption">
                  {p.name.split(" ").pop()}
                </FitText>
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
