import { useArabicMeta } from "@/lib/arabic-meta";
import type { DownloadItem } from "./downloads-store";

/** The Arabic name of a downloaded title; what was saved with it is the name it had then. */
export function useDownloadName(d: Pick<DownloadItem, "metaId" | "title" | "season">): string {
  return useArabicMeta({ id: d.metaId, type: d.season != null ? "series" : "movie", name: d.title }).name;
}
