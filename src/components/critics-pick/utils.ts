import { formatDate } from "@/lib/i18n";

export function upsizeTmdb(url?: string): string | undefined {
  if (!url) return url;
  return url.replace("/t/p/w780/", "/t/p/w1280/").replace("/t/p/w342/", "/t/p/w1280/");
}

export function profileUrl(path: string | null): string | undefined {
  return path ? `https://image.tmdb.org/t/p/w185${path}` : undefined;
}

export function escapeRx(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return formatDate(d, { year: "numeric", month: "short" });
}
