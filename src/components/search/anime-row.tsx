import { Star } from "lucide-react";
import { useArabicMeta } from "@/lib/arabic-meta";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";
import { usePosterChain } from "@/components/poster";
import { useCardPoster } from "@/lib/anime-art";
import { cardSized } from "@/lib/image-cache/tmdb-size";
import type { AnimeHit } from "@/lib/search-anime";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import type { Meta } from "@/lib/cinemeta";

const THUMB_PX = 64;

export function AnimeRow({ items, onClose }: { items: AnimeHit[]; onClose: () => void }) {
  const { openMeta } = useView();
  const t = useT();
  if (items.length === 0) return null;

  const open = (meta: Meta) => {
    onClose();
    openMeta(meta);
  };

  return (
    <section>
      <h3 className="mb-3 text-heading font-bold text-ink">
        {t("Anime")}
      </h3>
      <div className="grid min-w-0 gap-1 lg:grid-cols-2 lg:gap-x-8">
        {items.map(({ meta }) => (
          <AnimeRowItem key={meta.id} meta={meta} onOpen={open} />
        ))}
      </div>
    </section>
  );
}

function AnimeRowItem({ meta, onOpen }: { meta: Meta; onOpen: (meta: Meta) => void }) {
  const t = useT();
  const { settings } = useSettings();
  const shown = useArabicMeta(meta, true);
  const poster = usePosterChain(settings.rpdbKey, meta.id, meta.poster, meta.type === "movie" ? "movie" : "series");
  const { src: own } = useCardPoster(meta.id, poster.src);
  const small = own && cardSized(own, THUMB_PX * window.devicePixelRatio);
  return (
    <button
      onClick={() => onOpen(meta)}
      className="group -mx-3 flex min-w-0 items-center gap-4 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-elevated"
    >
      <span className="flex h-[96px] w-[64px] shrink-0 overflow-hidden rounded-md bg-canvas">
        {poster.src ? (
          <PictureImg src={small} spare={poster.src} onFail={poster.onError} className="h-full w-full object-cover" />
        ) : (
          <span className="m-auto text-micro text-ink-subtle">{t("No art")}</span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <FitText lines={2} data-no-translate className="text-subtitle font-semibold text-ink">{shown.name}</FitText>
        <span className="flex items-center gap-2 text-body text-ink-muted">
          {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
          {meta.imdbRating && (
            <span className="flex items-center gap-1 text-ink">
              <Star size={13} className="text-amber-400" fill="currentColor" strokeWidth={0} />
              {meta.imdbRating}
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
