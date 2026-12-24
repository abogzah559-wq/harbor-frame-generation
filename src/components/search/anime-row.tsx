import { Star } from "lucide-react";
import { useArabicMeta } from "@/lib/arabic-meta";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";
import { usePosterChain } from "@/components/poster";
import { useCardPoster } from "@/lib/anime-art";
import type { AnimeHit } from "@/lib/search";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import type { Meta } from "@/lib/cinemeta";

const toMeta = (hit: AnimeHit) =>
  ({
    id: `mal:${hit.malId}`,
    type: "anime",
    name: hit.name,
    poster: hit.poster ?? undefined,
    background: hit.background ?? undefined,
    description: hit.overview,
    releaseInfo: hit.year ?? undefined,
    imdbRating: hit.score > 0 ? hit.score.toFixed(1) : undefined,
  }) as Meta;

export function AnimeRow({ items, onClose }: { items: AnimeHit[]; onClose: () => void }) {
  const { openMeta } = useView();
  const t = useT();
  if (items.length === 0) return null;

  const open = (hit: AnimeHit) => {
    onClose();
    openMeta(toMeta(hit));
  };

  return (
    <section>
      <h3 className="mb-3 text-heading font-bold text-ink">
        {t("Anime")}
      </h3>
      <div className="grid min-w-0 gap-1 lg:grid-cols-2 lg:gap-x-8">
        {items.map((hit) => (
          <AnimeRowItem key={hit.malId} hit={hit} onOpen={open} />
        ))}
      </div>
    </section>
  );
}

function AnimeRowItem({ hit, onOpen }: { hit: AnimeHit; onOpen: (hit: AnimeHit) => void }) {
  const t = useT();
  const { settings } = useSettings();
  const shown = useArabicMeta(toMeta(hit), true);
  const poster = usePosterChain(settings.rpdbKey, `mal:${hit.malId}`, hit.poster ?? undefined, "series");
  const { src: own } = useCardPoster(`mal:${hit.malId}`, poster.src);
  return (
    <button
      onClick={() => onOpen(hit)}
      className="group -mx-3 flex min-w-0 items-center gap-4 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-elevated"
    >
      <span className="flex h-[96px] w-[64px] shrink-0 overflow-hidden rounded-md bg-canvas">
        {poster.src ? (
          <PictureImg src={own} spare={own === null ? null : poster.src} onFail={poster.onError} className="h-full w-full object-cover" />
        ) : (
          <span className="m-auto text-micro text-ink-subtle">{t("No art")}</span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <FitText lines={2} data-no-translate className="text-subtitle font-semibold text-ink">{shown.name}</FitText>
        <span className="flex items-center gap-2 text-body text-ink-muted">
          {hit.year && <span>{hit.year}</span>}
          {hit.score > 0 && (
            <span className="flex items-center gap-1 text-ink">
              <Star size={13} className="text-amber-400" fill="currentColor" strokeWidth={0} />
              {hit.score.toFixed(1)}
            </span>
          )}
        </span>
        {shown.description && (
          <span className="line-clamp-2 text-body text-ink-muted">
            {shown.description}
          </span>
        )}
      </span>
    </button>
  );
}
