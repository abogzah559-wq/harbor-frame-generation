import { useEffect, useRef, useState, type ReactNode } from "react";
import { useArabicText } from "@/lib/arabic-text";
import { Kashida } from "@/components/kashida";
import { MoreText, TextRoom } from "@/components/more-text";
import { NoAnswer } from "@/components/no-answer";
import { PageBanner, UNDER_BANNER } from "@/components/page-banner";
import { PickCard } from "@/components/pick-card";
import { SeriesProgress, SeriesProgressRoom } from "@/components/series-progress";
import { PlateName } from "@/components/title-plate";
import type { Meta } from "@/lib/cinemeta";
import { catalogCollection, catalogPicture } from "@/lib/collections-catalog";
import { heard } from "@/lib/feed/unanswered";
import { bannerSize, isTmdbPicture, tileSized, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { keptCollection, tmdbCollection } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useAskAgain } from "@/lib/use-ask-again";
import { useScrollMemory } from "@/lib/view";
import { useT } from "@/lib/i18n";

const STORY = "text-subtitle leading-[1.75] text-ink-muted";

export function CollectionView({ collectionId }: { collectionId: number }) {
  const t = useT();
  const { settings } = useSettings();
  const [data, setData] = useState(() => keptCollection(collectionId));
  const [loading, setLoading] = useState(!data);
  const { failed, setFailed, again, retry } = useAskAgain();
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollMemory(`collection-${collectionId}`, scrollRef);

  useEffect(() => {
    if (!settings.tmdbKey) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const kept = keptCollection(collectionId);
    setLoading(!kept);
    setData(kept);
    heard(() => tmdbCollection(settings.tmdbKey, collectionId)).then(({ got, lost }) => {
      if (cancelled) return;
      if (got) setData(got);
      setFailed(!got && !kept && lost);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [settings.tmdbKey, collectionId, again, setFailed]);

  // The name and the picture of its card, which need no key.
  const ours = catalogCollection(collectionId);
  const name = useArabicText(ours ? t(ours.name) : (data?.name ?? ""));
  const backdrop = data?.backdrop ?? (loading ? null : ours && catalogPicture(ours));
  const story = useArabicText(data?.overview ?? "");
  const years = data ? yearRange(data.parts) : null;

  return (
    <main ref={scrollRef} data-rail-flush className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
      <PageBanner
        owner={`collection:${collectionId}`}
        sources={[backdrop && isTmdbPicture(backdrop) ? tmdbSized(backdrop, bannerSize(windowPixels(), settings.heroFullQuality)) : backdrop]}
        preview={ours ? catalogPicture(ours) : data?.backdrop && tileSized(data.backdrop)}
        poster={data?.poster}
      >
        <p className="text-field font-medium text-ink-muted">{t("A film series")}</p>
        {loading && !data && !name ? (
          <div className="harbor-loading my-4 h-[clamp(44px,5vw,104px)] w-[min(9em,46vw)] rounded-lg" />
        ) : (
          <PlateName>{name || t("Collection")}</PlateName>
        )}
        <p className="mt-2 flex min-h-[1.6em] flex-wrap items-center gap-x-4 text-field font-medium text-ink">
          {data && data.parts.length > 0 && <span>{t("{n} films", { n: data.parts.length })}</span>}
          {years && <span className="tabular-nums text-ink-muted">{years}</span>}
        </p>
        {(story || (loading && !data)) && (
          // The room stays when the story comes: the name above it does not move.
          <div className="mt-4 grid max-w-[620px] *:[grid-area:1/1]">
            <TextRoom className={STORY} />
            {story && <MoreText text={story} className={STORY} />}
          </div>
        )}
        {data ? data.parts.length > 0 && <SeriesProgress films={data.parts} /> : loading && <SeriesProgressRoom />}
      </PageBanner>

      <div className={`${UNDER_BANNER} px-gutter pb-16`}>
        {(loading || (data && data.parts.length > 0)) && (
          <h2 className="mb-5 text-title font-bold text-ink"><Kashida>{t("Films of the series")}</Kashida></h2>
        )}
        {failed ? (
          <NoAnswer onRetry={retry} />
        ) : loading ? (
          <div className="poster-grid">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="harbor-loading aspect-[2/3] rounded-[var(--poster-radius,12px)]" />
            ))}
          </div>
        ) : !settings.tmdbKey ? (
          <Notice>{t("Add a TMDB key in Settings to browse collections.")}</Notice>
        ) : !data || data.parts.length === 0 ? (
          <Notice>{t("No films found in this collection.")}</Notice>
        ) : (
          <div className="poster-grid">
            {data.parts.map((m) => (
              <PickCard key={m.id} meta={m} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function yearRange(parts: Meta[]): string | null {
  const years = parts
    .map((p) => Number(p.releaseInfo))
    .filter((y) => Number.isFinite(y) && y > 1900);
  if (years.length === 0) return null;
  const lo = Math.min(...years);
  const hi = Math.max(...years);
  return lo === hi ? `${lo}` : `${lo}-${hi}`;
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="empty-note">
      {children}
    </div>
  );
}
