import { useArabicMeta } from "@/lib/arabic-meta";
import { useArabicEpisode, useArabicText } from "@/lib/arabic-text";
import type { CalendarItem } from "@/lib/calendar";
import { calendarToMeta } from "./utils";

/** The name of an item in Arabic: the series and the episode in it by themselves. */
export function useArabicName(item: CalendarItem): string {
  const title = useArabicMeta(calendarToMeta(item)).name;
  const at = item.episode != null ? item.name.indexOf(": ", item.show?.length) : -1;
  const episode = useArabicEpisode({ name: at < 0 ? "" : item.name.slice(at + 2) }).name;
  if (!item.show || !item.name.startsWith(item.show)) return title;
  const middle = item.name.slice(item.show.length, at < 0 ? undefined : at);
  return `${title}${middle}${episode && `: ${episode}`}`;
}

export function useArabicStory(item: CalendarItem): string {
  return useArabicText(item.overview);
}
