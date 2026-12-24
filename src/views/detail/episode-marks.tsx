/** What lies on the picture of an episode, and next to it: the same in every row,
 *  strip and grid of films, series and anime. */
import { Check, Eye, Play, Star } from "lucide-react";
import { ImdbIcon } from "@/components/icons/imdb-icon";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";

const LEAVES = "transition-opacity group-hover:opacity-0";
const COMES = "opacity-0 transition-opacity duration-200 group-hover:opacity-100";

export function EpisodeNumber({ n, leaves = false }: { n: number; leaves?: boolean }) {
  return (
    <span
      className={`absolute start-2 top-2 min-w-7 rounded-sm bg-black/75 px-1.5 py-0.5 text-center text-caption font-semibold text-white ${leaves ? LEAVES : ""}`}
    >
      {n}
    </span>
  );
}

export function EpisodeWatched({ leaves = false }: { leaves?: boolean }) {
  return (
    <span
      className={`absolute end-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-950/80 text-emerald-200 ring-1 ring-emerald-400/40 ${leaves ? LEAVES : ""}`}
    >
      <Check size={12} strokeWidth={3} />
    </span>
  );
}

export function EpisodeProgress({ ratio, leaves = false }: { ratio: number; leaves?: boolean }) {
  if (ratio <= 0.01) return null;
  return (
    <div className={`absolute inset-x-0 bottom-0 z-10 h-[3px] bg-black/55 ${leaves ? LEAVES : ""}`}>
      <div className="h-full bg-accent" style={{ width: `${Math.max(2, ratio * 100)}%` }} />
    </div>
  );
}

export function EpisodeRating({ value, isImdb }: { value: number; isImdb: boolean }) {
  return (
    <>
      {isImdb ? (
        <ImdbIcon className="h-3.5 w-auto rounded-[2px]" />
      ) : (
        <Star className="h-3.5 w-3.5 text-amber-400" fill="currentColor" strokeWidth={0} />
      )}
      <span className="text-body font-bold text-white">{value.toFixed(1)}</span>
    </>
  );
}

/** The rating on a picture: always there at the foot, or in place of the number
 *  while the mouse is over it. */
export function EpisodeRatingMark({ value, isImdb, comes = false }: { value: number | null | undefined; isImdb: boolean; comes?: boolean }) {
  if (!value || value <= 0) return null;
  return (
    <div
      className={`pointer-events-none absolute start-2 z-[6] flex items-center gap-1.5 rounded-sm bg-black/75 px-1.5 py-0.5 ${comes ? `top-2 ${COMES}` : "bottom-2"}`}
    >
      <EpisodeRating value={value} isImdb={isImdb} />
    </div>
  );
}

/** The way to the page of an episode. */
export function EpisodePageButton({ meta, season, episode, small = false }: { meta: Meta; season: number; episode: number; small?: boolean }) {
  const t = useT();
  const { openEpisodeDetail } = useView();
  return (
    <button
      type="button"
      onClick={() => openEpisodeDetail(meta.id, season, episode, meta)}
      aria-label={t("Episode details")}
      title={t("Episode details")}
      className={`flex shrink-0 items-center justify-center rounded-full transition-colors hover:text-ink ${
        small
          ? "p-1.5 text-ink-subtle hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          : "h-10 w-10 text-ink-muted hover:bg-raised"
      }`}
    >
      <Eye size={small ? 16 : 18} strokeWidth={2} />
    </button>
  );
}

/** The play button that a row shows over its picture. */
export function EpisodePlayMark() {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-canvas">
        <Play size={18} fill="currentColor" />
      </div>
    </div>
  );
}
