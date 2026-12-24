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

export function excerptReview(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length <= 320) return trimmed;
  const cutoff = trimmed.slice(0, 320);
  const lastSentence = Math.max(...[...cutoff.matchAll(/[.!?؟](?=\s)/g)].map((m) => m.index));
  if (lastSentence > 160) return trimmed.slice(0, lastSentence + 1);
  // Longer than the lines it is shown on: the last of them fades out.
  return cutoff;
}

export function formatReviewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return formatDate(d, { year: "numeric", month: "short" });
}
