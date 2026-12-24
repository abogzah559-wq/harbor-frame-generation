import { useEffect, useRef, useState, type ReactNode } from "react";
import { useArabicText } from "@/lib/arabic-text";
import { FitText } from "@/components/fit-text";
import { Kashida } from "@/components/kashida";
import { MoreText } from "@/components/more-text";
import { NoAnswer } from "@/components/no-answer";
import { PickCard } from "@/components/pick-card";
import { Picture, PictureImg } from "@/components/picture";
import type { Meta } from "@/lib/cinemeta";
import { catalogCollection, catalogPicture } from "@/lib/collections-catalog";
import { heard } from "@/lib/feed/unanswered";
import { keptCollection, tmdbCollection } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useAskAgain } from "@/lib/use-ask-again";
import { useScrollMemory } from "@/lib/view";
import { useT } from "@/lib/i18n";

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
      <div className="relative">
        {backdrop && (
          <div className="harbor-bleed-stremio pointer-events-none absolute inset-x-0 top-0 h-[max(560px,58vh)] overflow-hidden">
            <Picture owner={backdrop} sources={[backdrop]} />
            <div className="harbor-scrim-side absolute inset-0" />
            <div className="harbor-scrim-bottom absolute inset-0" />
          </div>
        )}
        <div className="relative px-gutter pt-28">
          <div className="mt-[clamp(24px,7vh,96px)] flex items-end gap-8 pb-2">
            {loading && !data && (
              <div className="harbor-loading hidden aspect-[2/3] w-[clamp(168px,13vw,280px)] shrink-0 rounded-xl sm:block" />
            )}
            {data?.poster && (
              <PictureImg
                src={data.poster}
                className="hidden aspect-[2/3] object-cover w-[clamp(168px,13vw,280px)] shrink-0 rounded-xl shadow-[0_28px_64px_-22px_rgba(0,0,0,0.75)] ring-1 ring-edge-soft sm:block"
              />
            )}
            <div className="min-w-0 max-w-3xl">
              <p className="text-field font-medium text-ink-muted">{t("A film series")}</p>
              {loading && !data ? (
                <div className="mt-1 text-[clamp(38px,4.2vw,84px)]">
                  <div className="flex h-[1.35em] items-center">
                    <div className="harbor-loading h-[0.8em] w-[min(9em,46vw)] rounded-lg" />
                  </div>
                  <div className="harbor-loading mt-3.5 h-6 w-40 rounded-md" />
                </div>
              ) : (
                <FitText as="h1" lines={3} min={0.55} data-no-translate className="mt-1 font-display text-[clamp(38px,4.2vw,84px)] font-bold leading-[1.35] text-ink">
                  {name || t("Collection")}
                </FitText>
              )}
              {data && data.parts.length > 0 && (
                <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-field font-medium text-ink">
                  <span>
                    {data.parts.length === 1
                      ? t("{n} film", { n: data.parts.length })
                      : t("{n} films", { n: data.parts.length })}
                  </span>
                  {years && (
                    <>
                      <span aria-hidden className="h-1 w-1 rounded-full bg-ink-subtle/60" />
                      <span className="tabular-nums">{years}</span>
                    </>
                  )}
                </div>
              )}
              {story && (
                <div className="mt-4">
                  <MoreText text={story} className="text-field leading-relaxed text-ink-muted" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="relative px-gutter pb-16 pt-10">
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
