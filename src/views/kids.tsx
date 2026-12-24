import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackToTop } from "@/components/back-to-top";
import { CatalogRows } from "@/components/catalog/catalog-rows";
import { CatalogCustomizeBar } from "@/components/catalog/customize-bar";
import { NoAnswer } from "@/components/no-answer";
import { ScrollRootContext } from "@/components/row";
import { RowSkeleton } from "@/components/row-skeleton";
import { TmdbNudge } from "@/components/nudge";
import { useMoreTitles, withRow } from "@/lib/feed/more-titles";
import { unanswered } from "@/lib/feed/unanswered";
import { topMovies, type Meta } from "@/lib/cinemeta";
import { recentlyPlayed } from "@/lib/playback-history";
import { listPager } from "@/lib/list-pager";
import { hasPageRowChanges, resetPageRows, usePageRows } from "@/lib/page-rows";
import { useSettings } from "@/lib/settings";
import { useAskAgain } from "@/lib/use-ask-again";
import { useScrollMemory } from "@/lib/view";
import { KidsDoodles } from "./kids/kids-doodles";
import { dropUnreleased } from "./kids/kids-filter";
import { KidsFranchiseRail } from "./kids/kids-franchise-rail";
import { KidsHero } from "./kids/kids-hero";
import { buildKidsHero, kidsSpecs } from "./kids/kids-specs";

const MAX_PER_ROW = 120;
const LOADING = [0, 1, 2].map((i) => <RowSkeleton key={i} />);

type KidsRow = {
  key: string;
  title: string;
  metas: Meta[];
  page: number;
  hasMore: boolean;
  fetcher?: (page: number) => Promise<Meta[]>;
};

export function Kids({ active = true }: { active?: boolean }) {
  const { settings } = useSettings();
  const pageRows = usePageRows("kids");
  const [hero, setHero] = useState<Meta[]>([]);
  const [rows, setRows] = useState<KidsRow[]>([]);
  const { failed, setFailed, again, retry } = useAskAgain();
  const scrollRef = useRef<HTMLElement>(null);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);

  useScrollMemory("kids", scrollRef, active);

  const scrollCb = useCallback((el: HTMLElement | null) => {
    (scrollRef as { current: HTMLElement | null }).current = el;
    setScrollEl(el);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const before = unanswered();
    (async () => {
      const seen = recentlyPlayed();
      if (settings.tmdbKey) {
        const heroPool = await buildKidsHero(settings.tmdbKey, seen).catch(() => [] as Meta[]);
        if (cancelled) return;
        setHero(dropUnreleased(heroPool));
        const specs = kidsSpecs(settings.tmdbKey);
        const firstPages = await Promise.all(
          specs.map((s) => s.fetcher(1).catch(() => [] as Meta[])),
        );
        if (cancelled) return;
        const built: KidsRow[] = specs
          .map((spec, i) => ({
            key: spec.key,
            title: spec.title,
            metas: firstPages[i],
            page: 1,
            hasMore: firstPages[i].length >= 14,
            fetcher: spec.fetcher,
          }))
          .filter((r) => r.metas.length > 0);
        if (built.length > 0) {
          setRows(built);
          setFailed(false);
          return;
        }
      }
      // No key, or one that TMDB refuses.
      const [anim, family] = await Promise.all([
        topMovies("Animation").catch(() => [] as Meta[]),
        topMovies("Family").catch(() => [] as Meta[]),
      ]);
      if (cancelled) return;
      setHero(dropUnreleased(anim.filter((m) => m.background)).slice(0, 5));
      const built: KidsRow[] = [];
      if (anim.length > 0) {
        built.push({
          key: "cinemeta-animation",
          title: "Animated Movies",
          metas: anim.slice(0, 30),
          page: 1,
          hasMore: false,
          fetcher: listPager(anim),
        });
      }
      if (family.length > 0) {
        built.push({
          key: "cinemeta-family",
          title: "Family Movies",
          metas: family.slice(0, 30),
          page: 1,
          hasMore: false,
          fetcher: listPager(family),
        });
      }
      setRows(built);
      setFailed(built.length === 0 && unanswered() !== before);
    })().catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [settings.tmdbKey, again, setFailed]);

  const loadMore = useMoreTitles(rows, (key, make) => setRows((rs) => withRow(rs, key, make)), MAX_PER_ROW);

  const restRows = useMemo(() => {
    const seen = new Set<string>();
    for (const m of hero) seen.add(m.id);
    return rows
      .map((r) => {
        const dedupedMetas = dropUnreleased(r.metas).filter((m) => {
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          return true;
        });
        return { ...r, metas: dedupedMetas };
      })
      .filter((r) => r.metas.length >= 4);
  }, [rows, hero]);

  return (
    <main ref={scrollCb} data-kids="on" className="relative h-full overflow-y-auto bg-canvas">
      <ScrollRootContext.Provider value={scrollEl}>
        <KidsHero featured={hero} notice={failed && <NoAnswer onRetry={retry} className="min-h-0! py-0!" />} />
        <div className="relative z-10 -mt-[14vh] flex min-h-[46vh] w-full flex-col gap-6 px-gutter pb-32 pt-3">
          <div aria-hidden className="kids-page-glow pointer-events-none absolute inset-0 -z-10" />
          <KidsDoodles />
          <div className="relative">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-10 bottom-0">
              <img src="/kids/doodles/lilleaflitter.png" alt="" draggable={false} className="absolute top-6 h-11 w-auto -rotate-12 ltr:left-[2%] rtl:right-[2%] opacity-90" />
              <img src="/kids/doodles/lilpurpocto.png" alt="" draggable={false} className="absolute left-[26%] top-9 h-12 w-auto opacity-90" />
              <img src="/kids/doodles/lilwhitestar.png" alt="" draggable={false} className="absolute left-[46%] top-3 h-6 w-auto opacity-80" />
              <img src="/kids/doodles/lilorangestar2.png" alt="" draggable={false} className="absolute left-[56%] top-11 h-9 w-auto opacity-90" />
              <img src="/kids/doodles/lilpurplestar.png" alt="" draggable={false} className="absolute left-[67%] top-4 h-14 w-auto opacity-85" />
            </div>
            <CatalogCustomizeBar
              editMode={pageRows.editMode}
              hasChanges={hasPageRowChanges(pageRows.custom)}
              onToggleEdit={() => pageRows.setEditMode((v) => !v)}
              onReset={() => pageRows.persist(resetPageRows())}
              kids
            />
          </div>
          {!settings.tmdbKey && <TmdbNudge />}
          {rows.length === 0 && !failed && LOADING}
          <CatalogRows
            rows={restRows}
            editMode={pageRows.editMode}
            custom={pageRows.custom}
            onPersist={pageRows.persist}
            scrollPrefix="kids"
            onLoadMore={loadMore}
            kids
            injectAfter={2}
            injectNode={settings.tmdbKey ? <KidsFranchiseRail /> : undefined}
          />
          <img
            src="/kids/octofooter.svg"
            alt=""
            draggable={false}
            className="pointer-events-none absolute bottom-0 end-0 w-[clamp(150px,18vw,280px)] opacity-95 rtl:-scale-x-100"
          />
        </div>
        <BackToTop scrollRef={scrollRef} />
      </ScrollRootContext.Provider>
    </main>
  );
}
