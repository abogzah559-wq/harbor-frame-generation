import { ChevronDown } from "lucide-react";
import { useEffect, useRef, type RefObject } from "react";
import { PickCard } from "@/components/pick-card";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(clamp(144px,10.6vw,260px),1fr))] gap-x-5 gap-y-8";
const PREVIEW = 24;

export function FilmGrid({
  films,
  total,
  loading,
  loadingMore,
  expanded,
  done,
  onViewAll,
  onLoadMore,
  scrollRoot,
  tint,
}: {
  films: Meta[];
  total: number;
  loading: boolean;
  loadingMore: boolean;
  expanded: boolean;
  done: boolean;
  onViewAll: () => void;
  onLoadMore: () => void;
  scrollRoot: RefObject<HTMLElement | null>;
  tint: string;
}) {
  const t = useT();
  const skeleton = loading && films.length === 0;
  if (!skeleton && films.length === 0) return null;
  const shown = expanded ? films : films.slice(0, PREVIEW);
  const canViewAll = !expanded && total > PREVIEW && films.length > 0;
  return (
    <section className="flex flex-col gap-5">
      <Header
        title={t("Winning films & shows")}
        count={skeleton ? null : total}
      />
      <div className={GRID}>
        {skeleton
          ? Array.from({ length: PREVIEW }).map((_, i) => <PosterSkeleton key={i} />)
          : shown.map((m) => <PickCard key={m.id} meta={m} />)}
        {expanded && loadingMore && Array.from({ length: 6 }).map((_, i) => <PosterSkeleton key={`m${i}`} />)}
      </div>

      {canViewAll && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={onViewAll}
            className="btn group"
          >
            {t("View all {n} winners", { n: total })}
            <ChevronDown
              size={15}
              strokeWidth={2.4}
              className="transition-transform duration-200 group-hover:translate-y-0.5"
              style={{ color: tint }}
            />
          </button>
        </div>
      )}

      {expanded && !done && <LoadMoreSentinel onLoadMore={onLoadMore} scrollRoot={scrollRoot} />}
    </section>
  );
}

function LoadMoreSentinel({
  onLoadMore,
  scrollRoot,
}: {
  onLoadMore: () => void;
  scrollRoot: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onLoadMore);
  cb.current = onLoadMore;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) cb.current();
      },
      { root: scrollRoot.current ?? null, rootMargin: "800px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [scrollRoot]);
  return <div ref={ref} aria-hidden className="h-1 w-full" />;
}

function PosterSkeleton() {
  return <div className="harbor-loading aspect-[2/3] rounded-[var(--poster-radius,12px)]" />;
}

function Header({ title, count }: { title: string; count: number | null }) {
  const t = useT();
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="section-title">{title}</h2>
      {count != null && count > 0 && (
        <span className="text-label text-ink-muted">
          {count === 1 ? t("{n} title", { n: count }) : t("{n} titles", { n: count })}
        </span>
      )}
    </div>
  );
}
