import { t } from "@/lib/i18n";
import type { CalendarFilter, CalendarItem } from "@/lib/calendar";
import { type LibraryItem } from "@/lib/stremio";
import type { Meta } from "@/lib/cinemeta";
import type { Cell } from "./types";
import { formatDate } from "@/lib/i18n";

/** "ديسمبر 2026" */
export function monthTitle(year: number, month: number): string {
  return formatDate(new Date(year, month, 1), { month: "long", year: "numeric" });
}

export function orderedWeekdayNames(weekStartsMonday: boolean): string[] {
  // 4 January 2026 is a Sunday.
  const first = weekStartsMonday ? 5 : 4;
  return Array.from({ length: 7 }, (_, i) => formatDate(new Date(2026, 0, first + i), { weekday: "short" }));
}

export const FILTERS: Array<{ id: CalendarFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "movie", label: "Movies" },
  { id: "tv", label: "TV" },
  { id: "anime", label: "Anime" },
];

export function calendarToMeta(item: CalendarItem): Meta {
  return {
    id: calendarBaseId(item.id),
    type: item.type === "tv" ? "series" : "movie",
    name: calendarBaseName(item.name),
    poster: item.poster ?? undefined,
    background: item.background ?? undefined,
    description: item.overview,
    releaseInfo: item.releaseDate.slice(0, 4),
    releaseDate: item.releaseDate,
  };
}

export function calendarEpisodeHint(item: CalendarItem): { season: number; episode: number } | null {
  const m = item.id.match(/:(\d+):(\d+)$/);
  if (!m) return null;
  return { season: Number(m[1]), episode: Number(m[2]) };
}

function calendarBaseId(id: string): string {
  return id.replace(/:(\d+):(\d+)$/, "").replace(/:premiere$/, "");
}

function calendarBaseName(name: string): string {
  const mark = ` (${t("premiere")})`;
  const plain = name.replace(/ S\d{2,}E\d{2,}.*$/, "");
  return plain.endsWith(mark) ? plain.slice(0, -mark.length) : plain;
}

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘“”'"`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function buildLibraryNameSet(items: LibraryItem[]): Set<string> {
  const out = new Set<string>();
  for (const item of items) {
    if (item.removed && !item.temp) continue;
    if (!item.name) continue;
    const t = item.type === "series" ? "tv" : "movie";
    out.add(`${normalizeName(item.name)}::${t}`);
  }
  return out;
}

export function buildMonthCells(year: number, month: number, weekStartsMonday = false): Cell[] {
  const first = new Date(year, month, 1);
  const weekStart = weekStartsMonday ? 1 : 0;
  const leadOffset = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(year, month, 1 - leadOffset);
  const cells: Cell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    cells.push({ date: d, iso, inMonth: d.getMonth() === month });
  }
  return cells;
}

export function formatDateLong(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  return formatDate(date, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}
