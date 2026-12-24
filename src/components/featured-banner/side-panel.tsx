import { Star } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { Picture } from "@/components/picture";
import { useEffect, useMemo, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { pickRandom } from "@/lib/feed/tags";
import { tmdbMovieImages } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useLocalizedOverview } from "@/lib/use-localized-overview";
import { useArabicMeta } from "@/lib/arabic-meta";
import { useLiveImdbRating } from "@/lib/live-imdb";
import { ImdbIcon } from "../icons/imdb-icon";
import type { LightboxState } from "./types";
import { t } from "@/lib/i18n";

const NONE: string[] = [];

export function SidePanel({
  meta,
  activeIndex,
  total,
  onOpenLightbox,
}: {
  meta: Meta;
  activeIndex: number;
  total: number;
  onOpenLightbox: (state: LightboxState) => void;
}) {
  const { settings } = useSettings();
  const [found, setFound] = useState<{ of: string; stills: string[] } | null>(null);
  const stills = found?.of === meta.id ? found.stills : NONE;
  const description = useLocalizedOverview(meta);
  const arTitle = useArabicMeta(meta).name;
  const live = useLiveImdbRating(meta);

  useEffect(() => {
    if (!settings.tmdbKey) return;
    let cancelled = false;
    tmdbMovieImages(settings.tmdbKey, meta.id)
      .then((stills) => cancelled || setFound({ of: meta.id, stills }))
      .catch(() => {}); // the title's own picture stands in
    return () => {
      cancelled = true;
    };
  }, [meta.id, settings.tmdbKey]);

  const fallbackBackdrop = meta.background ?? meta.poster;

  const tiles = useMemo(() => {
    const sample = stills.length > 4 ? pickRandom(stills, 4, Date.now() ^ stills.length) : stills;
    return Array.from({ length: 4 }, (_, i) => sample[i] ?? fallbackBackdrop);
  }, [stills, fallbackBackdrop]);

  const lightboxImages = stills.length > 0
    ? stills
    : fallbackBackdrop
      ? [fallbackBackdrop]
      : [];

  const openAt = (tileSrc: string | undefined) => {
    if (!tileSrc || lightboxImages.length === 0) return;
    const startIndex = Math.max(0, lightboxImages.indexOf(tileSrc));
    onOpenLightbox({ images: lightboxImages, startIndex, title: meta.name });
  };

  return (
    <aside className="flex flex-col gap-3 rounded-xl border border-edge-soft bg-elevated p-5">
      <div className="flex flex-col gap-1">
        <FitText as="h4" lines={2} data-no-translate className="text-heading font-bold text-ink">
          {arTitle}
        </FitText>
        <span className="text-body text-ink-muted">
          {t("{n} of {total}", { n: activeIndex + 1, total })}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 *:first:col-span-3">
        {tiles.map((src, i) => (
          <Still
            key={i}
            owner={meta.id}
            src={src}
            alt={meta.name}
            onClick={lightboxImages.length > 0 ? () => openAt(src) : undefined}
          />
        ))}
      </div>
      {description && (
        <p className="line-clamp-5 text-field leading-relaxed text-ink-muted [@media(min-height:1000px)]:line-clamp-[8]">
          {description}
        </p>
      )}
      {live.value && (
        <div className="mt-auto flex items-center gap-2 self-start text-field font-semibold text-ink">
          {live.isImdb ? (
            <ImdbIcon className="h-[16px] w-auto rounded-[2px]" />
          ) : (
            <Star className="h-[16px] w-[16px] text-amber-400" fill="currentColor" strokeWidth={0} />
          )}
          <span>{live.value}</span>
          <span className="font-normal text-ink-muted">{t("Top Rated")}</span>
        </div>
      )}
    </aside>
  );
}

function Still({
  owner,
  src,
  alt,
  onClick,
}: {
  owner: string;
  src: string | undefined;
  alt: string;
  onClick?: () => void;
}) {
  if (!src) {
    return <div className="aspect-[16/9] rounded-md bg-elevated/45" />;
  }
  if (!onClick) {
    return (
      <div className="relative aspect-[16/9] overflow-hidden rounded-md border border-edge-soft">
        <Picture owner={owner} sources={[src]} />
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("Enlarge the picture of {name}", { name: alt })}
      className="group/still relative aspect-[16/9] overflow-hidden rounded-md border border-edge-soft transition-colors duration-200 hover:border-ink"
    >
      <Picture owner={owner} sources={[src]} className="transition-transform duration-300 group-hover/still:scale-[1.04]" />
      <div
        aria-hidden
        className="absolute inset-0 bg-canvas/0 transition-colors duration-200 group-hover/still:bg-canvas/20"
      />
    </button>
  );
}
