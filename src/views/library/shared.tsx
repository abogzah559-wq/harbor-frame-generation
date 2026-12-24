import { Bookmark } from "lucide-react";
import { type Meta } from "@/lib/cinemeta";
import { POSTER_GRID_BASE } from "@/lib/row-layout";
import { useSettings } from "@/lib/settings";
import { useT, t } from "@/lib/i18n";
import { useParental } from "@/lib/parental";
import { useView } from "@/lib/view";
import { WatchlistCard } from "./watchlist-card";

export { WatchlistCard } from "./watchlist-card";
export { hydrateLibraryMeta } from "./hydrate-meta";

export type Tab = "watchlist" | "history" | "local" | "lists" | "trakt" | "anilist" | "simkl" | "mal";

export type TypeKey = "all" | "movie" | "series";

/** `ids`: every id under which the lists hold the title. */
export type WatchlistMerged = {
  key: string;
  meta: Meta;
  date: number | null;
  stremioId?: string;
  ids?: string[];
};

export function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`chip chip-quiet ${active ? "chip-on" : ""}`}
    >
      {children}
    </button>
  );
}

export function FilterBar({
  type,
  setType,
  query,
  setQuery,
  counts,
  trailing,
  hideTypePills,
}: {
  type: TypeKey;
  setType: (t: TypeKey) => void;
  query: string;
  setQuery: (q: string) => void;
  counts: { all: number; movie: number; series: number };
  trailing?: React.ReactNode;
  hideTypePills?: boolean;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-3">
      {!hideTypePills && (
        <div className="flex items-center gap-1 rounded-full bg-elevated/40 p-0.5 ring-1 ring-edge-soft/60">
          <FilterPill active={type === "all"} onClick={() => setType("all")}>
            {t("All")} <span className="font-normal opacity-70">{counts.all}</span>
          </FilterPill>
          <FilterPill active={type === "movie"} onClick={() => setType("movie")}>
            {t("Movies")} <span className="font-normal opacity-70">{counts.movie}</span>
          </FilterPill>
          <FilterPill active={type === "series"} onClick={() => setType("series")}>
            {t("Shows")} <span className="font-normal opacity-70">{counts.series}</span>
          </FilterPill>
        </div>
      )}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("Search title…")}
        className="field min-w-[220px] max-w-md flex-1 rounded-pill!"
      />
      {trailing}
    </div>
  );
}

export function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`chip chip-quiet ${active ? "chip-on" : ""}`}
    >
      {children}
    </button>
  );
}

export function applyFilter<T extends { meta: Meta }>(items: T[], type: TypeKey, query: string): T[] {
  const q = query.trim().toLowerCase();
  return items.filter((it) => {
    if (type !== "all" && it.meta.type !== type) return false;
    if (q && !(it.meta.name ?? "").toLowerCase().includes(q)) return false;
    return true;
  });
}

export function countByType<T extends { meta: Meta }>(items: T[]) {
  return {
    all: items.length,
    movie: items.filter((i) => i.meta.type === "movie").length,
    series: items.filter((i) => i.meta.type === "series").length,
  };
}

export function bucketFor(ms: number | null, nowMs: number): { rank: number; label: string } {
  if (ms == null) return { rank: 1000, label: t("No date") };
  const days = (nowMs - ms) / 86400_000;
  if (days < 1) return { rank: 0, label: t("Today") };
  if (days < 7) return { rank: 1, label: t("This week") };
  if (days < 30) return { rank: 2, label: t("This month") };
  const year = new Date(ms).getFullYear();
  const thisYear = new Date(nowMs).getFullYear();
  return { rank: 10 + (thisYear - year), label: String(year) };
}

export function groupByDate<T extends { date: number | null }>(
  entries: T[],
): Array<{ label: string; items: T[] }> {
  const now = Date.now();
  const sorted = [...entries].sort((a, b) => (b.date ?? -Infinity) - (a.date ?? -Infinity));
  const groups = new Map<string, { rank: number; label: string; items: T[] }>();
  for (const e of sorted) {
    const b = bucketFor(e.date, now);
    let g = groups.get(b.label);
    if (!g) {
      g = { rank: b.rank, label: b.label, items: [] };
      groups.set(b.label, g);
    }
    g.items.push(e);
  }
  return [...groups.values()].sort((a, b) => a.rank - b.rank);
}

export type SortKey = "recent" | "title" | "year";

function releaseYear(m: Meta): number {
  return parseInt((m.releaseInfo ?? "").slice(0, 4), 10) || 0;
}

export function sortedGroups<T extends { meta: Meta; date: number | null }>(
  entries: T[],
  sort: SortKey,
): Array<{ label: string; items: T[] }> {
  if (sort === "title") {
    const items = [...entries].sort((a, b) =>
      (a.meta.name ?? "").localeCompare(b.meta.name ?? "", undefined, { sensitivity: "base" }),
    );
    return [{ label: "A to Z", items }];
  }
  if (sort === "year") {
    const items = [...entries].sort((a, b) => releaseYear(b.meta) - releaseYear(a.meta));
    return [{ label: "By year", items }];
  }
  return groupByDate(entries);
}

export function SortControl() {
  const t = useT();
  const { settings, update } = useSettings();
  const options: Array<[SortKey, string]> = [
    ["recent", t("Recent")],
    ["title", t("A-Z")],
    ["year", t("Year")],
  ];
  return (
    <div className="flex items-center gap-1 rounded-full bg-elevated/40 p-0.5 ring-1 ring-edge-soft/60">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => update({ librarySort: key })}
          className={`chip chip-quiet ${settings.librarySort === key ? "chip-on" : ""}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** `removable`: the entries `onRemove` is for; all of them when it is left out. */
export function GroupedGrid<T extends WatchlistMerged>({
  groups,
  onRemove,
  removable,
}: {
  groups: Array<{ label: string; items: T[] }>;
  onRemove?: (entry: T) => void;
  removable?: (entry: T) => boolean;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-7">
      {groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-3">
          <h3 className="text-heading font-bold text-ink">
            {t(g.label)} <span className="ms-1 text-ink-subtle/70">{g.items.length}</span>
          </h3>
          <Grid>
            {g.items.map((it) => (
              <WatchlistCard
                key={it.key}
                meta={it.meta}
                ids={it.ids}
                onRemove={onRemove && (!removable || removable(it)) ? () => onRemove(it) : undefined}
              />
            ))}
          </Grid>
        </div>
      ))}
    </div>
  );
}

/** The place of a list that is still coming. */
export function LoadingGrid() {
  return (
    <div className="poster-grid" aria-hidden>
      {Array.from({ length: 16 }, (_, i) => (
        <div key={i} className="harbor-loading aspect-[2/3] rounded-[var(--poster-radius,12px)]" />
      ))}
    </div>
  );
}

export function EmptyWatchlist({ connected }: { connected: boolean }) {
  const t = useT();
  const { setView } = useView();
  const { locked, hiddenTabs } = useParental();
  return (
    <div className="empty-state">
      <Bookmark size={28} strokeWidth={1.6} className="text-ink-subtle" />
      <h2 className="text-subtitle font-semibold text-ink">{t("Your watchlist is empty")}</h2>
      <p className="max-w-md text-label leading-relaxed text-ink-muted">
        {t("Right-click any title in Harbor or hit \"Add to Watchlist\" on its detail page to save it here.")}
        {connected
          ? t(" Anything you save also syncs to your Trakt account.")
          : t(" Connect Trakt in Settings to sync this list across devices.")}
      </p>
      {!(locked && hiddenTabs.movies) && (
        <button type="button" onClick={() => setView("movies")} className="btn btn-primary">
          {t("Browse movies")}
        </button>
      )}
    </div>
  );
}

export function Grid({ children }: { children: React.ReactNode }) {
  const { settings } = useSettings();
  const base = Math.round(POSTER_GRID_BASE * settings.posterScale);
  return (
    <div
      className="grid gap-x-4 gap-y-8"
      style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${base}px, 1fr))` }}
    >
      {children}
    </div>
  );
}

export function parseTs(s: string | undefined | null): number | null {
  if (!s) return null;
  const n = Date.parse(s);
  return Number.isNaN(n) ? null : n;
}
