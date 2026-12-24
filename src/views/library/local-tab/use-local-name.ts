import { useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { localEntryToMeta, type LocalEntry } from "@/lib/local-library";

/** The title a file was matched with, else what is read from its name. */
export const localMeta = (entry: LocalEntry): Meta =>
  localEntryToMeta(entry) ?? { id: `local:${entry.id}`, type: entry.type === "show" ? "series" : "movie", name: entry.title };

/** The Arabic name of a file that was matched, else the name read from it. */
export const useLocalName = (entry: LocalEntry): string => useArabicMeta(localMeta(entry)).name;
