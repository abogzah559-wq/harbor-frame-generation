import { useT } from "@/lib/i18n";
import type { MatchTeamStatRow, SportsMatchDetail } from "@/lib/sports/espn";
import { TeamCrest } from "../live-home/sports/team-crest";
import { FitText } from "@/components/fit-text";

const number = (raw: string) => parseFloat(raw.replace(/,/g, "")) || 0;
/** "28-1-0" is a record, not an amount. */
const isAmount = (raw: string) => /^[\d.,]*%?$/.test(raw.trim());

/** A panel of figures under the names of the two teams. */
export function StatsPanel({ detail, rows, children }: { detail: SportsMatchDetail; rows: MatchTeamStatRow[]; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-5 rounded-xl border border-edge-soft bg-surface p-6 lg:p-8 min-[144rem]:gap-7">
      <div className="flex items-center justify-between gap-4 border-b border-edge-soft pb-4 text-label font-bold text-ink min-[144rem]:text-subtitle">
        <span className="flex min-w-0 items-center gap-2.5">
          <TeamCrest side={detail.home} className="h-8 w-8" letter="text-caption" />
          <FitText data-no-translate>{detail.home.name}</FitText>
        </span>
        <span className="flex min-w-0 flex-row-reverse items-center gap-2.5">
          <TeamCrest side={detail.away} className="h-8 w-8" letter="text-caption" />
          <FitText data-no-translate>{detail.away.name}</FitText>
        </span>
      </div>
      {rows.map((row, i) => (
        <StatRow key={`${row.label}-${i}`} row={row} />
      ))}
      {children}
    </div>
  );
}

function StatRow({ row }: { row: MatchTeamStatRow }) {
  const t = useT();
  const home = number(row.homeValue);
  const away = number(row.awayValue);
  const all = home + away || 1;
  const unit = row.label === "Possession" && !row.homeValue.includes("%") ? "%" : "";
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-4">
        <span className={`text-subtitle min-[144rem]:text-title ${home >= away ? "font-bold text-ink" : "font-medium text-ink-muted"}`}>{row.homeValue || "0"}{unit}</span>
        <span className="text-label text-ink-muted min-[144rem]:text-subtitle">{t(row.label)}</span>
        <span className={`text-end text-subtitle min-[144rem]:text-title ${away >= home ? "font-bold text-ink" : "font-medium text-ink-muted"}`}>{row.awayValue || "0"}{unit}</span>
      </div>
      {isAmount(row.homeValue) && isAmount(row.awayValue) && (
        <div className="grid grid-cols-2 gap-1">
          <span className="flex h-1.5 justify-end min-[144rem]:h-2 overflow-hidden rounded-full bg-ink/10">
            <span className="h-full rounded-full bg-ink" style={{ width: `${(home / all) * 100}%` }} />
          </span>
          <span className="h-1.5 min-[144rem]:h-2 overflow-hidden rounded-full bg-ink/10">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${(away / all) * 100}%` }} />
          </span>
        </div>
      )}
    </div>
  );
}

export function StatsTab({ detail }: { detail: SportsMatchDetail }) {
  const rows = detail.allStats.filter((r) => r.homeValue || r.awayValue);
  const half = Math.ceil(rows.length / 2);
  if (rows.length < 6) return <div className="mx-auto w-full max-w-[960px]"><StatsPanel detail={detail} rows={rows} /></div>;
  return (
    <div className="grid min-h-[46vh] gap-6 lg:grid-cols-2">
      <StatsPanel detail={detail} rows={rows.slice(0, half)} />
      <StatsPanel detail={detail} rows={rows.slice(half)} />
    </div>
  );
}
