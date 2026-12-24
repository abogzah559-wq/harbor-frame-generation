import { useCallback, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { HeroPicture } from "@/components/hero-picture";
import { Kashida } from "@/components/kashida";
import { MoreText } from "@/components/more-text";
import { useTitleArt } from "@/lib/anime-art";
import { useArabicMeta, useArabicStory } from "@/lib/arabic-meta";
import { useArabicEpisode } from "@/lib/arabic-text";
import type { Meta } from "@/lib/cinemeta";
import { useSharpStill } from "@/lib/episode-picture";
import { namedEpisode, useWholeEpisode } from "@/lib/shown-episode";
import { useT } from "@/lib/i18n";
import type { PlayEpisode } from "@/lib/view";

/** What is about to be played, above its sources: a wide picture, the name,
 *  where it belongs and its story, in the middle of the page. */
export function PickerHeader({
  meta,
  episode: given,
  onBack,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  /** Only where the window has no top bar to carry the way back. */
  onBack?: () => void;
}) {
  const t = useT();
  const { episode, pending } = useWholeEpisode(meta, namedEpisode(meta, given));
  const [pixels, setPixels] = useState(0);
  // Grows with the window; a smaller one has no need of another picture.
  const measure = useCallback((box: HTMLDivElement | null) => {
    if (!box) return;
    const look = () => setPixels((was) => Math.max(was, Math.round(box.offsetWidth * window.devicePixelRatio)));
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  const still = useSharpStill(episode?.still, pixels);
  const art = useTitleArt(meta);
  const none = still === "" && art.settled && !art.backdrop;
  return (
    <header className="flex flex-col items-center gap-7 text-center">
      {onBack && (
        <button type="button" onClick={onBack} className="btn btn-glass self-start">
          <ArrowLeft size={16} className="dir-icon" />
          {t("Back")}
        </button>
      )}
      {!none && (
        // Never so high that the first source is out of the window.
        <div ref={measure} data-picture className="relative aspect-video w-[min(100%,calc(clamp(180px,100vh-620px,38vh)*16/9))] overflow-hidden rounded-xl bg-elevated shadow-[0_32px_80px_-28px_rgba(0,0,0,0.85)]">
          {pixels > 0 && still !== null && <HeroPicture meta={meta} first={still} pixels={pixels} fullQuality />}
          <div aria-hidden className="absolute inset-0 rounded-xl ring-1 ring-inset ring-ink/10" />
        </div>
      )}
      {episode ? <AboutEpisode meta={meta} episode={episode} pending={pending} /> : <AboutFilm meta={meta} />}
    </header>
  );
}

/** The episode's own name and story, never the story of its series. */
function AboutEpisode({ meta, episode, pending }: { meta: Meta; episode: PlayEpisode; pending: boolean }) {
  const t = useT();
  const { name } = useArabicMeta(meta);
  const told = useArabicEpisode({ name: episode.name ?? "", overview: episode.overview ?? "" });
  const place = t("Season {s} · Episode {e}", { s: episode.imdbSeason ?? episode.season, e: episode.imdbEpisode ?? episode.episode });
  return (
    <About
      name={told.waiting ? "\u00a0" : told.name || t("Episode {n}", { n: episode.episode })}
      place={[name, place]}
      story={told.waiting ? undefined : told.overview}
      pending={told.waiting ? !!told.overview : pending && !told.overview}
    />
  );
}

function AboutFilm({ meta }: { meta: Meta }) {
  const t = useT();
  const { name } = useArabicMeta(meta);
  const { story, pending } = useArabicStory(meta);
  return <About name={name} place={[meta.releaseInfo, ...(meta.genres ?? []).slice(0, 2).map((g) => t(g))]} story={story} pending={pending} />;
}

function About({ name, place, story, pending }: { name: string; place: Array<string | undefined>; story?: string; pending: boolean }) {
  return (
    <div className="flex w-full max-w-3xl flex-col items-center gap-2">
      <FitText as="h1" data-no-translate lines={2} min={0.6} className="title-room w-full font-display text-[clamp(30px,2.5vw,48px)] font-bold leading-[1.4] text-ink">
        <Kashida>{name}</Kashida>
      </FitText>
      <p className="text-field font-medium text-ink-muted">{place.filter(Boolean).join(" · ")}</p>
      {story ? (
        <MoreText text={story} lines={3} className="mt-1 text-field leading-[1.75] text-ink-muted" />
      ) : (
        pending && (
          <div aria-hidden data-story-waiting className="mt-1 flex w-full flex-col items-center gap-3 py-2">
            <span className="harbor-loading h-4 w-full rounded" />
            <span className="harbor-loading h-4 w-3/5 rounded" />
          </div>
        )
      )}
    </div>
  );
}
