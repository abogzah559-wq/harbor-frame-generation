import { Kashida } from "@/components/kashida";
import { Bookmark, BookmarkCheck, Info, Play, SkipForward, Star, ThumbsDown } from "lucide-react";
import type { FeedItem } from "@/lib/feed";
import { useT, runtimeText, t as uiText } from "@/lib/i18n";
import { useTmdbImdbId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useArabicMeta } from "@/lib/arabic-meta";
import { useLocalizedOverview } from "@/lib/use-localized-overview";
import { smartPlayEpisode } from "@/lib/smart-play";
import { useView } from "@/lib/view";
import { toggleWatchlist, useInWatchlist } from "@/lib/watchlist";
import { useLiveImdbRating } from "@/lib/live-imdb";
import { ImdbIcon } from "./icons/imdb-icon";
import { MetaAwardsCorner } from "./meta-awards-corner";
import { Poster } from "./poster";

/** Which way the title is on its way out. */
export type Leaving = "skip" | "block" | "back" | null;

export function FeedHero({
  item,
  position,
  total,
  leaving,
  onSkip,
  onNotInterested,
}: {
  item: FeedItem;
  position: number;
  total: number;
  leaving: Leaving;
  onSkip: () => void;
  onNotInterested?: () => void;
}) {
  const { settings } = useSettings();
  const { openMeta, openPicker } = useView();
  const t = useT();
  const meta = item.meta;
  const description = useLocalizedOverview(meta);
  const resolvedImdb = useTmdbImdbId(meta.id);
  const live = useLiveImdbRating(meta);
  const saved = useInWatchlist(meta.id, [resolvedImdb]);
  const backdrop = meta.background
    ? meta.background.replace(/\/t\/p\/w\d+\//, "/t/p/w1280/")
    : meta.poster;
  const name = useArabicMeta(meta).name;

  return (
    <article className={`flex flex-1 flex-col justify-end px-gutter pb-5 pt-28 transition-opacity duration-200 ease-out ${leaving ? "opacity-0" : ""}`}>
      <div className="absolute inset-0 overflow-hidden" aria-hidden>
        <Poster src={backdrop} fallbacks={[meta.poster]} seed={meta.id} ratio="wide" className="h-full w-full rounded-none" />
        <div className="harbor-scrim-side absolute inset-0" />
        <div className="harbor-scrim-bottom absolute inset-x-0 bottom-0 h-[85%]" />
      </div>
      <MetaAwardsCorner meta={meta} imdbId={resolvedImdb} at="end-gutter bottom-[clamp(190px,24vh,280px)]" />

      <div
        className={`relative flex max-w-[min(760px,60vw)] flex-col items-start transition-transform duration-200 ease-out ${
          leaving === "skip" ? "translate-x-8" : leaving === "back" ? "-translate-x-8" : leaving === "block" ? "scale-[0.98]" : ""
        }`}
      >
        <h1 className="flex items-baseline gap-3 text-field font-medium text-accent">
          {t("Discovery Queue")}
          <span className="text-body text-ink-muted">{t("{shown} of {total}", { shown: position + 1, total })}</span>
        </h1>
        <h2 data-no-translate className="title-room line-clamp-2 font-display text-[clamp(44px,5vw,104px)] font-bold leading-[1.45] text-ink">
          <Kashida>{name}</Kashida>
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-field font-medium text-ink">
          <span>{uiText(item.tag)}</span>
          {live.value && (
            <span className="inline-flex items-center gap-2">
              {live.isImdb ? <ImdbIcon className="h-[14px] w-auto rounded-[2px]" /> : <Star size={15} className="text-amber-400" fill="currentColor" strokeWidth={0} />}
              {live.value}
            </span>
          )}
          {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
          {meta.runtime && <span>{runtimeText(meta.runtime)}</span>}
          {meta.type === "series" && item.tag.toLowerCase() !== "series" && <span className="text-ink-muted">{t("Series")}</span>}
          {meta.genres && meta.genres.length > 0 && (
            <span className="text-ink-muted">{meta.genres.slice(0, 3).map((g) => uiText(g)).join(" · ")}</span>
          )}
        </div>
        {description && <p className="mt-4 line-clamp-2 max-w-[68ch] text-subtitle leading-[1.75] text-ink-muted">{description}</p>}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => openPicker(meta, smartPlayEpisode(meta), { autoPlay: settings.instantPlay })}
            className="btn btn-lg btn-primary"
          >
            <Play size={18} fill="currentColor" />
            {t("Play tonight")}
          </button>
          <button
            type="button"
            aria-pressed={saved}
            onClick={() => toggleWatchlist({ id: meta.id, type: meta.type, name: meta.name, poster: meta.poster, imdbId: resolvedImdb })}
            className="btn btn-lg btn-glass"
          >
            {saved ? <BookmarkCheck size={18} className="text-accent" /> : <Bookmark size={18} />}
            {saved ? t("Saved") : t("Save")}
          </button>
          <button type="button" onClick={onSkip} className="btn btn-lg btn-glass">
            <SkipForward size={18} />
            {t("Skip")}
          </button>
          {onNotInterested && (
            <button type="button" onClick={onNotInterested} className="btn btn-lg btn-glass">
              <ThumbsDown size={18} />
              {t("Not interested")}
            </button>
          )}
          <button type="button" onClick={() => openMeta(meta)} aria-label={t("See details")} title={t("See details")} className="btn btn-lg btn-icon btn-glass">
            <Info size={20} />
          </button>
        </div>
      </div>
    </article>
  );
}
