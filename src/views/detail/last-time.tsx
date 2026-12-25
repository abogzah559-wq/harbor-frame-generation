import { MoreText, TextRoom } from "@/components/more-text";
import { Poster } from "@/components/poster";
import { useArabicEpisode } from "@/lib/arabic-text";
import type { Meta } from "@/lib/cinemeta";
import { timeAgo, useT } from "@/lib/i18n";
import { episodeLabel } from "@/lib/i18n/format";
import { useWholeEpisode } from "@/lib/shown-episode";

/** So long after an episode nobody needs to be told what was in it. */
const AWAY_MS = 4 * 24 * 60 * 60_000;

export const wasAway = (last: { t?: number } | null, now = Date.now()): boolean => !!last?.t && now - last.t > AWAY_MS;

/** Back after a while: the episode the viewer stopped at and what happened in it.
 *  Only that one, which they have seen, so that nothing is given away. */
export function LastTime({ meta, last }: { meta: Meta; last: { season: number; episode: number; t?: number } }) {
  const t = useT();
  const { episode, pending } = useWholeEpisode(meta, last);
  const told = useArabicEpisode({ name: episode?.name ?? "", overview: episode?.overview });
  const waiting = pending || !!told.waiting;
  if (!waiting && !told.overview) return null;
  return (
    <section data-last-time className="flex items-center gap-7">
      <div className="hidden w-[clamp(200px,17vw,340px)] shrink-0 sm:block">
        <Poster src={episode?.still} seed={`${meta.id}:${last.season}:${last.episode}`} ratio="landscape" className="rounded-xl" />
      </div>
      <div className="min-w-0 max-w-[760px]">
        <p className="text-label font-medium text-accent">
          {t("Where you stopped")} · {timeAgo(last.t)}
        </p>
        <h2 data-no-translate className={`mt-1 text-subtitle font-bold text-ink ${waiting ? "opacity-0" : "transition-opacity duration-200"}`}>
          {episodeLabel(last.season, last.episode)}
          {told.name && ` · ${told.name}`}
        </h2>
        <div className="mt-2">
          {waiting ? <TextRoom lines={2} className="text-field leading-[1.75]" /> : <MoreText text={told.overview!} lines={2} className="text-field leading-[1.75] text-ink-muted" />}
        </div>
      </div>
    </section>
  );
}
