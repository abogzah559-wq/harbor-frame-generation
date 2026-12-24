import { ArrowLeft } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { HeroPicture } from "@/components/hero-picture";
import { Kashida } from "@/components/kashida";
import { MoreText } from "@/components/more-text";
import { useArabicMeta, useArabicStory } from "@/lib/arabic-meta";
import { useArabicEpisode } from "@/lib/arabic-text";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import type { PlayEpisode } from "@/lib/view";

/** What is about to be played, above its sources: a wide picture, the name,
 *  where it belongs and its story, in the middle of the page. */
export function PickerHeader({
  meta,
  episode,
  picture,
  onBack,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  picture: { url?: string; spare?: string };
  /** Only where the window has no top bar to carry the way back. */
  onBack?: () => void;
}) {
  const t = useT();
  const { name } = useArabicMeta(meta);
  const film = useArabicStory(meta);
  const told = useArabicEpisode({ name: episode?.name ?? "", overview: episode?.overview ?? "" });
  const place = episode
    ? [name, t("Season {s} · Episode {e}", { s: episode.imdbSeason ?? episode.season, e: episode.imdbEpisode ?? episode.episode })]
    : [meta.releaseInfo, ...(meta.genres ?? []).slice(0, 2).map((g) => t(g))];
  const story = episode ? told.overview : film.story;
  return (
    <header className="flex flex-col items-center gap-7 text-center">
      {onBack && (
        <button type="button" onClick={onBack} className="btn btn-glass self-start">
          <ArrowLeft size={16} className="dir-icon" />
          {t("Back")}
        </button>
      )}
      {picture.url && (
        // Never so high that the first source is out of the window.
        <div data-picture className="relative aspect-video w-[min(100%,calc(clamp(180px,100vh-620px,38vh)*16/9))] overflow-hidden rounded-xl bg-elevated shadow-[0_32px_80px_-28px_rgba(0,0,0,0.85)]">
          <HeroPicture owner={meta.id} url={picture.url} fallback={picture.spare} fullQuality />
          <div aria-hidden className="absolute inset-0 rounded-xl ring-1 ring-inset ring-ink/10" />
        </div>
      )}
      <div className="flex w-full max-w-3xl flex-col items-center gap-2">
        <FitText as="h1" data-no-translate lines={2} min={0.6} className="title-room w-full font-display text-[clamp(30px,2.5vw,48px)] font-bold leading-[1.4] text-ink">
          <Kashida>{episode ? told.name || t("Episode {n}", { n: episode.episode }) : name}</Kashida>
        </FitText>
        <p className="text-field font-medium text-ink-muted">{place.filter(Boolean).join(" · ")}</p>
        {story && <MoreText key={story} text={story} lines={3} className="mt-1 text-field leading-[1.75] text-ink-muted" />}
      </div>
    </header>
  );
}
