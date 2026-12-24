import { ArrowLeft, SearchX } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { SearchField } from "@/components/search-field";
import { PageHeader } from "@/components/page-header";
import { BackToTop } from "@/components/back-to-top";
import { NoAnswer } from "@/components/no-answer";
import { CollectionCard } from "@/components/collection-card";
import { HarborLoader } from "@/components/harbor-loader";
import { catalogCollection, COLLECTION_CATEGORIES, COLLECTIONS_CATALOG } from "@/lib/collections-catalog";
import { layoutHasGlobalBack } from "@/lib/theme";
import { tmdbSearchCollections, type CollectionHit } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useScrollMemory, useView } from "@/lib/view";
import { useT } from "@/lib/i18n";
import { useAskAgain } from "@/lib/use-ask-again";
import { useCategoryFeed } from "./collections/use-category-feed";
import { ahead } from "@/lib/visibility";

const FEED_QUERY = "collection";

function stripSuffix(name: string): string {
  return name.replace(/\s*[-:]?\s*(?:the\s+)?collection$/i, "").trim() || name;
}

/** Skipped while off screen. That clips the cell, so it leaves room around the
 *  card for it to grow and cast its shadow under the mouse. */
const CELL: CSSProperties = { contentVisibility: "auto", containIntrinsicSize: "auto 220px", overflowClipMargin: "40px" };

export function CollectionsView() {
  const t = useT();
  const { settings } = useSettings();
  const { goBack } = useView();
  const scrollRef = useRef<HTMLElement>(null);
  useScrollMemory("collections", scrollRef);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const searchActive = query.trim().length >= 2;
  const remoteQuery = searchActive ? query.trim() : category === "All" ? FEED_QUERY : "";

  const [hits, setHits] = useState<CollectionHit[]>([]);
  const [page, setPage] = useState(0);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const queryEpoch = useRef(0);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const { failed, setFailed, again, retry } = useAskAgain();

  const curated = useMemo(() => {
    if (category === "All") return COLLECTIONS_CATALOG;
    return COLLECTIONS_CATALOG.filter((c) => c.cats.includes(category));
  }, [category]);

  const catFeed = useCategoryFeed({
    tmdbKey: settings.tmdbKey,
    category,
    active: !!settings.tmdbKey && !searchActive && category !== "All",
    stripSuffix,
    again,
    onAnswer: useCallback((came: boolean) => setFailed(!came), [setFailed]),
  });

  useEffect(() => setFailed(false), [remoteQuery, category, setFailed]);

  useEffect(() => {
    queryEpoch.current += 1;
    setHits([]);
    setPage(0);
    setDone(!remoteQuery);
    setLoading(false);
    loadingRef.current = false;
  }, [remoteQuery]);

  useEffect(() => {
    if (done || !remoteQuery) return;
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || loadingRef.current) return;
        loadingRef.current = true;
        setLoading(true);
        const next = page + 1;
        const epoch = queryEpoch.current;
        const delay = searchActive && next === 1 ? 350 : 0;
        const timer = window.setTimeout(() => {
          if (queryEpoch.current !== epoch) return;
          tmdbSearchCollections(settings.tmdbKey, remoteQuery, next)
            .then(({ hits: batch, totalPages }) => {
              if (queryEpoch.current !== epoch) return;
              setFailed(false);
              setPage(next);
              if (batch.length === 0 || next >= totalPages) setDone(true);
              setHits((prev) => {
                const seen = new Set(prev.map((h) => h.id));
                const fresh = batch.filter(
                  (h) =>
                    !seen.has(h.id) &&
                    !(remoteQuery === FEED_QUERY && catalogCollection(h.id)),
                );
                return [...prev, ...fresh];
              });
            })
            .catch(() => {
              if (queryEpoch.current === epoch) setFailed(true);
            })
            .finally(() => {
              if (queryEpoch.current !== epoch) return;
              loadingRef.current = false;
              setLoading(false);
            });
        }, delay);
        return () => window.clearTimeout(timer);
      },
      ahead(1200),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [remoteQuery, page, done, searchActive, settings.tmdbKey, again, setFailed]);

  const none = searchActive && done && !failed && hits.length === 0;

  return (
    <main ref={scrollRef} className="absolute inset-0 z-30 overflow-y-auto bg-canvas">
      <div className="flex w-full flex-col px-gutter pb-24">
        <div className="pt-24 lg:pt-28">
          <PageHeader
            title={t("Film series")}
            text={t("Every saga in one place. Search anything: if it exists, it's here.")}
            before={
              !layoutHasGlobalBack() && (
                <button type="button" onClick={goBack} aria-label={t("Back")} className="btn btn-icon">
                  <ArrowLeft size={20} strokeWidth={2} className="dir-icon" />
                </button>
              )
            }
          />
        </div>

        <div className="harbor-stuck-bar sticky top-20 z-40 -mx-gutter mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 px-gutter py-3">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={t("Search every collection on TMDB...")}
            className="w-full max-w-md"
          />
          {!searchActive && (
            <div className="flex flex-wrap items-center gap-2">
              {["All", ...COLLECTION_CATEGORIES].map((c) => (
                <button key={c} type="button" onClick={() => setCategory(c)} className={`chip ${category === c ? "chip-on" : ""}`}>
                  {t(c)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-10">
          {!searchActive && (
            <section className="flex flex-col gap-5">
              <p className="text-label text-ink-subtle">
                {curated.length === 1
                  ? t("{label} · {n} collection", {
                      label: category === "All" ? t("Featured") : t(category),
                      n: curated.length,
                    })
                  : t("{label} · {n} collections", {
                      label: category === "All" ? t("Featured") : t(category),
                      n: curated.length,
                    })}
              </p>
              <div className="grid grid-cols-2 gap-5 lg:grid-cols-3 2xl:grid-cols-4">
                {curated.map((c) => (
                  <div
                    key={c.id}
                    style={CELL}
                  >
                    <CollectionCard id={c.id} name={c.name} />
                  </div>
                ))}
              </div>
            </section>
          )}

          {settings.tmdbKey && !searchActive && category !== "All" && !(catFeed.done && catFeed.hits.length === 0) && (
            <section className="flex flex-col gap-5">
              {(catFeed.hits.length > 0 || catFeed.loading || failed) && (
                <p className="text-label text-ink-subtle">{t("More {category}", { category: t(category) })}</p>
              )}
              {catFeed.hits.length > 0 && (
                <div className="grid grid-cols-2 gap-5 lg:grid-cols-3 2xl:grid-cols-4">
                  {catFeed.hits.map((h) => (
                    <div
                      key={h.id}
                      style={CELL}
                    >
                      <CollectionCard
                        id={h.id}
                        name={h.name}
                        knownBackdrop={h.backdrop}
                        knownCount={h.count}
                      />
                    </div>
                  ))}
                </div>
              )}
              {!catFeed.done && <div ref={catFeed.sentinelRef} className="h-2" />}
              {failed && <NoAnswer onRetry={retry} />}
              {catFeed.loading && !failed && (
                <div className="flex justify-center py-6">
                  <HarborLoader size="sm" />
                </div>
              )}
              {catFeed.done && (
                <p className="py-4 text-center text-body text-ink-subtle">
                  {t("That's every {category} collection we could find.", { category: t(category) })}
                </p>
              )}
            </section>
          )}

          {!settings.tmdbKey && searchActive && (
            <div className="empty-note">{t("Add a TMDB key in Settings to browse collections.")}</div>
          )}

          {settings.tmdbKey && remoteQuery && (
            <section className="flex flex-col gap-5">
              {none ? (
                <div className="empty-state">
                  <SearchX aria-hidden />
                  <h2>{t('No matches for "{query}"', { query: query.trim() })}</h2>
                  <p>{t("Try the name of the first film in the series.")}</p>
                </div>
              ) : (
                <p className="text-label text-ink-subtle">
                  {searchActive ? t('Results for "{query}"', { query: query.trim() }) : t("Every collection")}
                </p>
              )}
              <div className="grid grid-cols-2 gap-5 lg:grid-cols-3 2xl:grid-cols-4">
                {hits.map((h) => (
                  <div
                    key={h.id}
                    style={CELL}
                  >
                    <CollectionCard
                      id={h.id}
                      name={stripSuffix(h.name)}
                      knownBackdrop={h.backdrop}
                    />
                  </div>
                ))}
              </div>
              {!done && <div ref={sentinelRef} className="h-2" />}
              {failed && <NoAnswer onRetry={retry} />}
              {loading && !failed && (
                <div className="flex justify-center py-6">
                  <HarborLoader size="sm" />
                </div>
              )}
              {done && hits.length > 0 && (
                <p className="py-4 text-center text-body text-ink-subtle">
                  {t("That's every collection TMDB knows about.")}
                </p>
              )}
            </section>
          )}
        </div>
      </div>
      <BackToTop scrollRef={scrollRef} />
    </main>
  );
}
