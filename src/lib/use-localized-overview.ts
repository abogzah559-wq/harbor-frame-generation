import { useEffect, useState } from "react";
import { useArabicStory } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { cleanStory } from "@/lib/clean-story";
import { effectiveTmdbLanguage } from "@/lib/providers/tmdb/tmdb-client";
import { tmdbMetadataOverview } from "@/lib/providers/tmdb/tmdb-lite";
import { useSettings } from "@/lib/settings";

export type Story = { story: string | undefined; /** on its way, nothing to show yet */ pending: boolean };

/** The story in the language titles are shown in: Arabic, unless the user picked
 *  another one for them. */
export function useStory(meta: Meta): Story {
  const arabic = useArabicStory(meta);
  const { settings } = useSettings();
  const wantsArabic = effectiveTmdbLanguage().toLowerCase().startsWith("ar");
  const [picked, setPicked] = useState<{ id: string; text?: string } | null>(null);
  useEffect(() => {
    if (wantsArabic) return;
    let alive = true;
    void tmdbMetadataOverview(settings.tmdbKey, meta.id).then((text) => alive && setPicked({ id: meta.id, text }));
    return () => {
      alive = false;
    };
  }, [meta.id, settings.tmdbKey, wantsArabic]);
  if (wantsArabic) return arabic;
  const own = picked?.id === meta.id ? picked.text : undefined;
  return { story: own || cleanStory(meta.description) || arabic.story, pending: false };
}

export function useLocalizedOverview(meta: Meta): string | undefined {
  return useStory(meta).story;
}
