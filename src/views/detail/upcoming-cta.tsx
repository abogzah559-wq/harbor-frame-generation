import { CalendarClock } from "lucide-react";
import { daysFromTodayLocal, formatAirDate } from "@/lib/dates";
import type { TmdbDetail } from "@/lib/providers/tmdb";
import { useT } from "@/lib/i18n";
import { Tooltip } from "./tooltip";

export function UpcomingCta({ detail, onTry }: { detail: TmdbDetail | null; onTry: () => void }) {
  const t = useT();
  const date = detail?.kind === "movie" ? detail?.releaseDate : detail?.firstAirDate;
  const friendly = upcomingDateLabel(t, date);
  return (
    <Tooltip label={t("Not officially released yet. Click to search anyway in case of an early release.")}>
      <button
        onClick={onTry}
        className="btn btn-lg group"
      >
        <CalendarClock size={18} strokeWidth={2} />
        <span>{t("Upcoming")}</span>
        {friendly && (
          <span className="text-label font-medium text-ink-subtle group-hover:text-ink-muted">
            · {friendly}
          </span>
        )}
      </button>
    </Tooltip>
  );
}

function upcomingDateLabel(
  t: (key: string, vars?: Record<string, string | number>) => string,
  date: string | null | undefined,
): string | null {
  const d = daysFromTodayLocal(date);
  if (d == null || d <= 0) return null;
  if (d === 1) return t("tomorrow");
  if (d < 7) return t("in {d} days", { d });
  if (d < 14) return t("next week");
  if (d < 60) return t("in {n} weeks", { n: Math.round(d / 7) });
  if (date) return formatAirDate(date);
  return null;
}
