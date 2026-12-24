import { useState } from "react";
import { formatDate, useT } from "@/lib/i18n";
import { leagueName, matchEventText, matchStatus, sideScore, wonWithoutScore } from "@/lib/sports/arabic";
import { LEAGUES, type SportsGame, type SportsMatchDetail, type SportsSide } from "@/lib/sports/espn";
import { LiveBadge } from "../live-badge";
import { fmtClock } from "../live-home/now-format";
import { TeamCrest } from "../live-home/sports/team-crest";
import { CardMark } from "./event-mark";
import { eventSide, type Side } from "./sides";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";

export function Scoreboard({ game, detail }: { game: SportsGame; detail: SportsMatchDetail | null }) {
  return (
    <section className="relative overflow-hidden rounded-xl border border-edge-soft bg-surface">
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-raised/60 to-transparent" />
      <Watermark logo={game.home.logo} className="-start-[6%]" />
      <Watermark logo={game.away.logo} className="-end-[6%]" />
      {/* Two rows of the teams' own: the names stand on one line, whatever hangs below them. */}
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-6 px-6 py-8 lg:grid-rows-[auto_auto] lg:content-center lg:items-center lg:gap-x-[clamp(32px,4vw,112px)] lg:px-12 lg:py-[clamp(28px,4.4vh,64px)]">
        <Team side="home" game={game} detail={detail} />
        <Middle game={game} />
        <Team side="away" game={game} detail={detail} />
      </div>
    </section>
  );
}

/** The team's own mark, very large and faint, running off the edge of the board. */
function Watermark({ logo, className }: { logo: string; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!logo || failed === logo) return null;
  return (
    <PictureImg
      src={logo}
      aria-hidden
      onFail={() => setFailed(logo)}
      className={`pointer-events-none absolute top-1/2 h-[190%] w-[34%] -translate-y-1/2 object-contain opacity-[0.07] ${className}`}
    />
  );
}

function Team({ side, game, detail }: { side: Side; game: SportsGame; detail: SportsMatchDetail | null }) {
  const team = game[side];
  const home = side === "home";
  const stats = home ? detail?.homeStats : detail?.awayStats;
  const yellow = parseInt(stats?.yellowCards || "0", 10) || 0;
  const red = parseInt(stats?.redCards || "0", 10) || 0;
  const scorers = detail ? scorersOf(detail, side) : [];
  const text = home ? "lg:col-start-1" : "lg:col-start-2";
  return (
    <div
      className={`flex min-w-0 flex-col items-center gap-5 text-center lg:row-span-2 lg:grid lg:grid-rows-subgrid lg:items-start lg:gap-x-8 lg:gap-y-0 ${
        home ? "lg:grid-cols-[minmax(0,1fr)_auto] lg:text-end" : "lg:grid-cols-[auto_minmax(0,1fr)] lg:text-start"
      }`}
    >
      <TeamCrest
        side={team}
        className={`h-24 w-24 lg:row-span-2 lg:row-start-1 lg:h-[clamp(112px,8.4vw,184px)] lg:w-[clamp(112px,8.4vw,184px)] lg:self-center ${home ? "lg:col-start-2" : "lg:col-start-1"}`}
        letter="text-[clamp(32px,2.6vw,60px)]"
      />
      <FitText
        as="h2"
        lines={2}
        data-no-translate
        className={`text-balance text-[clamp(24px,2.1vw,48px)] font-bold leading-[1.35] text-ink lg:self-end ${text}`}
      >
        {team.name || team.abbr}
      </FitText>
      <div className={`flex min-w-0 flex-col items-center gap-3 lg:pt-3 ${text} ${home ? "lg:items-end" : "lg:items-start"}`}>
        {(yellow > 0 || red > 0) && (
          <div className="flex items-center gap-4 text-field font-semibold text-ink-muted">
            {yellow > 0 && <span className="flex items-center gap-2"><CardMark type="yellow_card" />{yellow}</span>}
            {red > 0 && <span className="flex items-center gap-2"><CardMark type="red_card" />{red}</span>}
          </div>
        )}
        {scorers.length > 0 && (
          <ul className={`hidden flex-col gap-0.5 text-label text-ink-muted lg:flex ${home ? "lg:items-end" : "lg:items-start"}`}>
            {scorers.map((s) => (
              <li key={s.name} className="flex max-w-full gap-2">
                <FitText data-no-translate>{s.name}</FitText>
                <span className="flex shrink-0 gap-1.5 text-ink-subtle">
                  {s.minutes.map((m) => (
                    <bdi key={m}>{m}</bdi>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** One line for each scorer, with the minutes of all of their goals. */
function scorersOf(detail: SportsMatchDetail, side: Side): { name: string; minutes: string[] }[] {
  const found = new Map<string, string[]>();
  for (const e of detail.events) {
    if (e.type !== "goal" || !e.participantName || eventSide(detail, e) !== side) continue;
    const own = /own goal/i.test(e.text) ? ` (${matchEventText(e)})` : "";
    found.set(e.participantName, [...(found.get(e.participantName) ?? []), `${e.time}${own}`]);
  }
  return [...found].slice(0, 5).map(([name, minutes]) => ({ name, minutes }));
}

function Middle({ game }: { game: SportsGame }) {
  const t = useT();
  const hasTime = game.startMs > 0;
  const big = "text-[clamp(56px,6vw,132px)] font-bold leading-none";
  const day = hasTime ? formatDate(game.startMs, { weekday: "long", day: "numeric", month: "long" }) : "";
  return (
    <div className="flex flex-col items-center gap-5 text-center lg:row-span-2">
      <League tag={game.league} />
      {wonWithoutScore(game) ? (
        <span className="text-[clamp(32px,3vw,64px)] font-bold leading-none text-ink-subtle">{t("VS")}</span>
      ) : game.state === "pre" ? (
        <span className="text-[clamp(36px,3.6vw,80px)] font-bold leading-tight text-ink">
          {hasTime ? fmtClock(game.startMs) : t("TBD")}
        </span>
      ) : (
        <div className={`flex items-center gap-[0.22em] ${big}`}>
          <Score side={game.home} other={game.away} game={game} />
          <span className="h-[0.07em] w-[0.24em] rounded-full bg-ink-subtle" />
          <Score side={game.away} other={game.home} game={game} />
        </div>
      )}
      <div className="flex flex-col items-center gap-1.5">
        {game.state === "in" ? (
          <LiveBadge large text={matchStatus(game)} />
        ) : (
          <span className="text-subtitle font-bold text-ink">{winner(game, t) ?? matchStatus(game)}</span>
        )}
        {day && (
          <span className="text-label text-ink-muted">
            {game.state === "pre" ? day : `${day} · ${fmtClock(game.startMs)}`}
          </span>
        )}
      </div>
    </div>
  );
}

function winner(game: SportsGame, t: (key: string) => string): string | null {
  if (!wonWithoutScore(game)) return null;
  return `${t("WIN")} ${game.home.winner ? game.home.name : game.away.name}`;
}

function Score({ side, other, game }: { side: SportsSide; other: SportsSide; game: SportsGame }) {
  const lost = game.state === "post" && other.winner && !side.winner;
  const text = sideScore(side) || "0";
  return <span className={`${lost ? "text-ink-subtle" : "text-ink"} ${text.length > 4 ? "text-[0.4em]" : ""}`}>{text}</span>;
}

function League({ tag }: { tag: string }) {
  const logo = LEAGUES.find((l) => l.tag === tag)?.logo;
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex items-center gap-2.5 rounded-full border border-edge-soft bg-canvas/40 px-4 py-1.5 text-label font-semibold text-ink-muted">
      {logo && !failed && <PictureImg src={logo} onFail={() => setFailed(true)} className="h-6 w-6 object-contain" />}
      {leagueName(tag)}
    </span>
  );
}
