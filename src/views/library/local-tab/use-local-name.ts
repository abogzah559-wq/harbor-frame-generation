import { useArabicMeta } from "@/lib/arabic-meta";
import type { LocalEntry } from "@/lib/local-library";

/** The Arabic name of a file that was matched, else the name read from it. */
export function useLocalName(entry: LocalEntry): string {
  const show = entry.type === "show";
  const id = entry.tmdbId != null ? `tmdb:${show ? "tv" : "movie"}:${entry.tmdbId}` : entry.imdbId;
  return useArabicMeta({
    id: id ?? `local:${entry.id}`,
    type: show ? "series" : "movie",
    name: entry.title,
  }).name;
}
