import { untilArabic, useArabicEpisode } from "@/lib/arabic-text";
import { useT } from "@/lib/i18n";

/** An episode's name in Arabic, or its number when it has none. */
export function EpisodeName({ name, number }: { name?: string | null; number: number }) {
  const t = useT();
  const { name: arabic, waiting } = useArabicEpisode({ name: name ?? "" });
  return <span className={untilArabic(waiting)}>{arabic || t("Episode {n}", { n: number })}</span>;
}
