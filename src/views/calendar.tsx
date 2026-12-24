import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  applyCalendarFilter,
  groupByDate,
  todayLocalISO,
  type CalendarFilter,
  type CalendarItem,
} from "@/lib/calendar";
import { CalendarSkeleton } from "./calendar/calendar-skeleton";
import { CustomCalendarBar } from "./calendar/custom-bar";
import { useCalendarData } from "./calendar/use-calendar-data";
import { PageHeader } from "@/components/page-header";
import { useAuth } from "@/lib/auth";
import { library, type LibraryItem } from "@/lib/stremio";
import { useSettings } from "@/lib/settings";
import { useTrakt } from "@/lib/trakt/provider";
import { useSimkl } from "@/lib/simkl/provider";
import { useScrollMemory, useView } from "@/lib/view";
import { useT } from "@/lib/i18n";
import { AuthModal } from "@/components/auth-modal";
import { DayModal } from "./calendar/day-modal";
import { NoAnswer } from "@/components/no-answer";
import { EmptyState, NoKeyState, NotSignedInState } from "./calendar/empty-states";
import { MonthGrid } from "./calendar/month-grid";
import { SourceSwitcher } from "./calendar/source-switcher";
import {
  buildLibraryNameSet,
  buildMonthCells,
  calendarEpisodeHint,
  calendarToMeta,
  FILTERS,
  monthTitle,
  normalizeName,
} from "./calendar/utils";
import { errorText } from "@/lib/i18n/errors";

export function CalendarView() {
  const t = useT();
  const { settings, update } = useSettings();
  const { authKey } = useAuth();
  const [showAuth, setShowAuth] = useState(false);
  const { openSettings, openMeta } = useView();
  const today = useMemo(() => new Date(), []);
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [filter, setFilter] = useState<CalendarFilter>("all");
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollMemory("calendar", scrollRef);
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [dayModal, setDayModal] = useState<string | null>(null);

  const source = settings.calendarSource;
  const { isConnected: traktConnected } = useTrakt();
  const { isConnected: simklConnected } = useSimkl();

  const { items, loading, error, retry } = useCalendarData({
    source,
    authKey,
    traktConnected,
    simklConnected,
    settings,
    year,
    month,
  });

  useEffect(() => {
    if (!authKey || source !== "all") {
      setLibraryItems([]);
      return;
    }
    let cancelled = false;
    library(authKey)
      .then((rows) => {
        if (!cancelled) setLibraryItems(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authKey, source]);

  const libraryNames = useMemo(() => buildLibraryNameSet(libraryItems), [libraryItems]);

  const filtered = useMemo(() => {
    if (source !== "all" && source !== "simkl-anticipated") return items;
    let out = applyCalendarFilter(items, filter);
    if (source === "all" && watchlistOnly) {
      out = out.filter((i) => {
        const t = i.type === "tv" ? "tv" : "movie";
        return libraryNames.has(`${normalizeName(i.name)}::${t}`);
      });
    }
    return out;
  }, [source, items, filter, watchlistOnly, libraryNames]);

  const grouped = useMemo(() => groupByDate(filtered), [filtered]);
  const cells = useMemo(
    () => buildMonthCells(year, month, settings.weekStartsMonday),
    [year, month, settings.weekStartsMonday],
  );

  const openItem = useCallback(
    (item: CalendarItem) => {
      openMeta(calendarToMeta(item), { episodeHint: calendarEpisodeHint(item) ?? undefined });
    },
    [openMeta],
  );

  const goPrev = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };
  const goNext = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };
  const goToday = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
  };

  const todayISO = todayLocalISO();
  const dayModalItems = dayModal ? grouped.get(dayModal) ?? [] : [];

  const showAllControls = source === "all";
  const showPremiereFilters = source === "simkl-anticipated";

  let body: React.ReactNode;
  if (source === "library" && !authKey) {
    body = <NotSignedInState onSignIn={() => setShowAuth(true)} />;
  } else if (source === "all" && !settings.tmdbKey) {
    body = <NoKeyState onSetup={() => openSettings("library")} />;
  } else if (error) {
    body = <NoAnswer title={t("Couldn't load the calendar")} text={errorText(error)} onRetry={retry} />;
  } else if (loading && filtered.length === 0) {
    body = <CalendarSkeleton />;
  } else if (filtered.length === 0) {
    body = <EmptyState source={source} filter={filter} watchlistOnly={watchlistOnly} onAll={() => update({ calendarSource: "all" })} />;
  } else {
    body = (
      <MonthGrid
        cells={cells}
        grouped={grouped}
        todayISO={todayISO}
        weekStartsMonday={settings.weekStartsMonday}
        onOpenItem={openItem}
        onOpenDay={(iso) => setDayModal(iso)}
      />
    );
  }

  return (
    <main className="flex h-full flex-col overflow-hidden">
      <header className="mx-gutter shrink-0 border-b border-edge-soft pb-4 pt-24 lg:pt-28">
        <PageHeader
          title={t("Calendar")}
          text={t("Upcoming movies and episodes, day by day.")}
        />
        <nav className="mt-4 flex flex-wrap items-center gap-3">
          <SourceSwitcher
            value={source}
            onChange={(s) => update({ calendarSource: s })}
            traktConnected={traktConnected}
            simklConnected={simklConnected}
          />
          <button
            onClick={() => update({ weekStartsMonday: !settings.weekStartsMonday })}
            className={`chip ${settings.weekStartsMonday ? "chip-on" : ""}`}
          >
            {t("Start week on Monday")}
          </button>
          {source === "custom" && (
            <CustomCalendarBar
              tmdbKey={settings.tmdbKey}
              traktConnected={traktConnected}
              value={settings.customCalendar}
              onChange={(next) => update({ customCalendar: next })}
            />
          )}
          {showAllControls && (
            <>
              <span className="mx-1 h-5 w-px bg-edge-soft" />
              <div className="flex flex-wrap items-center gap-2">
                {FILTERS.map((f) => {
                  const active = filter === f.id;
                  const count =
                    f.id === "all"
                      ? filtered.length
                      : applyCalendarFilter(items, f.id).length;
                  return (
                    <button
                      key={f.id}
                      onClick={() => setFilter(f.id)}
                      className={`chip ${active ? "chip-on" : ""}`}
                    >
                      {t(f.label)}
                      <span
                        className={`text-caption font-normal ${
                          active ? "text-canvas/65" : "text-ink-subtle"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
                <button
                  onClick={() => authKey && setWatchlistOnly((v) => !v)}
                  disabled={!authKey}
                  title={!authKey ? t("Sign in to filter by your library") : undefined}
                  className={`chip ${watchlistOnly ? "chip-on" : ""}`}
                >
                  <Star
                    size={16}
                    strokeWidth={2}
                    className={watchlistOnly ? "fill-canvas" : ""}
                  />
                  {t("Watchlist only")}
                </button>
              </div>
            </>
          )}
          {showPremiereFilters && (
            <>
              <span className="mx-1 h-5 w-px bg-edge-soft" />
              <div className="flex flex-wrap items-center gap-2">
                {FILTERS.map((f) => {
                  const active = filter === f.id;
                  const count =
                    f.id === "all" ? items.length : applyCalendarFilter(items, f.id).length;
                  return (
                    <button
                      key={f.id}
                      onClick={() => setFilter(f.id)}
                      className={`chip ${active ? "chip-on" : ""}`}
                    >
                      {t(f.label)}
                      <span
                        className={`text-caption font-normal ${
                          active ? "text-canvas/65" : "text-ink-subtle"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <div className="ms-auto flex shrink-0 items-center gap-2">
            <button type="button" onClick={goPrev} className="btn btn-sm btn-icon" aria-label={t("Previous month")}>
              <ChevronLeft size={20} strokeWidth={2} className="dir-icon" />
            </button>
            <h2 className="min-w-[11rem] text-center text-subtitle font-bold text-ink">{monthTitle(year, month)}</h2>
            <button type="button" onClick={goNext} className="btn btn-sm btn-icon" aria-label={t("Next month")}>
              <ChevronRight size={20} strokeWidth={2} className="dir-icon" />
            </button>
            <button type="button" onClick={goToday} className="btn btn-sm">
              {t("Today")}
            </button>
          </div>
        </nav>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-gutter py-8">{body}</div>

      {dayModal && dayModalItems.length > 0 && (
        <DayModal
          dateISO={dayModal}
          items={dayModalItems}
          onClose={() => setDayModal(null)}
          onOpenItem={(it) => {
            setDayModal(null);
            openItem(it);
          }}
        />
      )}

      {showAuth && <AuthModal onClose={() => setShowAuth(false)} />}
    </main>
  );
}
