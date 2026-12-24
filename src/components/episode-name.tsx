import { useArabicEpisode } from "@/lib/arabic-text";
import { useT } from "@/lib/i18n";

/** An episode's name in Arabic, or its number when it has none. */
export function EpisodeName({ name, number }: { name?: string | null; number: number }) {
  const t = useT();
  return <>{useArabicEpisode({ name: name ?? "" }).name || t("Episode {n}", { n: number })}</>;
}
