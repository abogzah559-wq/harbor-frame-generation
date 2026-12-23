import { ChevronLeft, ChevronRight, Clapperboard } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FeedHero } from "@/components/feed-hero";
import { Poster } from "@/components/poster";
import { extendPool, getPool, type FeedItem } from "@/lib/feed";
import { rankByAffinity } from "@/lib/feed/rank";
import { blockQueueItem, filterQueuePool, shuffleQueuePool, snoozeQueueItem } from "@/lib/feed/skipped";
import { getDownvotedIds, getUpvotedIds } from "@/lib/feed/preferences";
import { useSettings } from "@/lib/settings";
import { useInWatchlist } from "@/lib/watchlist";
import { useEdgeFade } from "@/lib/use-edge-fade";
import { useT } from "@/lib/i18n";

const LOW_WATER_MARK = 6;

let savedActiveId: string | null = null;

type LeaveAnim = "skip" | "block" | "back" | null;

export function QueueView() {
  const { settings } = useSettings();
  const [pool, setPool] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(() => savedActiveId);
  const [leaveAnim, setLeaveAnim] = useState<LeaveAnim>(null);

  useEffect(() => {
    let cancelled = false;
    getPool(settings.tmdbKey)
      .then((items) => {
        if (cancelled) return;
        const blocked = new Set<string>([...getDownvotedIds(), ...getUpvotedIds()]);
        const filtered = filterQueuePool(items).filter((it) => !blocked.has(it.meta.id));
        const shuffled = shuffleQueuePool(filtered);
        setPool(rankByAffinity(shuffled));
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setPool([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.tmdbKey]);

  useEffect(() => {
    savedActiveId = activeId;
  }, [activeId]);

  const activeIndex = useMemo(() => {
    if (activeId) {
      const i = pool.findIndex((p) => p.meta.id === activeId);
      if (i >= 0) return i;
    }
    return 0;
  }, [activeId, pool]);

  const item = pool[activeIndex];

  const jump = useCallback(
    (i: number, direction: LeaveAnim = null) => {
      const next = pool[i];
      if (!next || leaveAnim) return;
      if (direction) {
        setLeaveAnim(direction);
        window.setTimeout(() => {
          setActiveId(next.meta.id);
          setLeaveAnim(null);
        }, 200);
      } else {
        setActiveId(next.meta.id);
      }
    },
    [pool, leaveAnim],
  );

  const nextIdAfterRemoval = useCallback(
    () => pool[activeIndex + 1]?.meta.id ?? pool[activeIndex - 1]?.meta.id ?? null,
    [pool, activeIndex],
  );

  const onSkip = useCallback(() => {
    if (!item || leaveAnim) return;
    const id = item.meta.id;
    const nextId = nextIdAfterRemoval();
    snoozeQueueItem(id);
    setLeaveAnim("skip");
    window.setTimeout(() => {
      setPool((p) => p.filter((it) => it.meta.id !== id));
      setActiveId(nextId);
      setLeaveAnim(null);
    }, 200);
  }, [item, leaveAnim, nextIdAfterRemoval]);

  const onNotInterested = useCallback(() => {
    if (!item || leaveAnim) return;
    const id = item.meta.id;
    const nextId = nextIdAfterRemoval();
    blockQueueItem(id);
    setLeaveAnim("block");
    window.setTimeout(() => {
      setPool((p) => p.filter((it) => it.meta.id !== id));
      setActiveId(nextId);
      setLeaveAnim(null);
    }, 240);
  }, [item, leaveAnim, nextIdAfterRemoval]);

  const itemSaved = useInWatchlist(item?.meta.id);
  const savedRef = useRef<{ id: string | null; saved: boolean }>({ id: null, saved: false });
  useEffect(() => {
    const id = item?.meta.id ?? null;
    const prev = savedRef.current;
    if (id && id === prev.id && itemSaved && !prev.saved) {
      const nextId = nextIdAfterRemoval();
      snoozeQueueItem(id);
      window.setTimeout(() => {
        setPool((p) => p.filter((it) => it.meta.id !== id));
        setActiveId(nextId);
      }, 120);
    }
    savedRef.current = { id, saved: itemSaved };
  }, [item, itemSaved, nextIdAfterRemoval]);

  const extensionPageRef = useRef(2);
  const extendingRef = useRef(false);
  useEffect(() => {
    if (loading) return;
    if (!settings.tmdbKey) return;
    const remaining = pool.length - activeIndex - 1;
    if (remaining > LOW_WATER_MARK) return;
    if (extendingRef.current) return;
    extendingRef.current = true;
    const page = extensionPageRef.current;
    extensionPageRef.current = page + 1;
    let cancelled = false;
    void (async () => {
      try {
        const more = await extendPool(settings.tmdbKey, page);
        if (cancelled) return;
        const existingIds = new Set(pool.map((p) => p.meta.id));
        const fresh = more.filter((m) => !existingIds.has(m.meta.id));
        const filtered = filterQueuePool(fresh);
        if (filtered.length === 0) return;
        setPool((p) => [...p, ...shuffleQueuePool(filtered)]);
      } finally {
        extendingRef.current = false;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, settings.tmdbKey, pool, activeIndex]);

  const onPrev = useCallback(() => {
    if (activeIndex > 0) jump(activeIndex - 1, "back");
  }, [activeIndex, jump]);

  const onNext = useCallback(() => {
    if (activeIndex < pool.length - 1) jump(activeIndex + 1, "skip");
  }, [activeIndex, pool.length, jump]);

  const leaveClass =
    leaveAnim === "skip"
      ? "translate-x-8 opacity-0 transition-[transform,opacity] duration-200 ease-out"
      : leaveAnim === "back"
        ? "-translate-x-8 opacity-0 transition-[transform,opacity] duration-200 ease-out"
        : leaveAnim === "block"
          ? "scale-[0.98] opacity-0 blur-sm transition-[transform,opacity,filter] duration-[240ms] ease-out"
          : "transition-[transform,opacity] duration-200 ease-out";

  return (
    <main className="relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-canvas">
      {item ? (
        <div className="relative flex min-h-full flex-col">
          <div className={`${leaveClass} flex flex-1 flex-col`}>
            <FeedHero
              item={item}
              position={activeIndex}
              total={pool.length}
              onSkip={onSkip}
              onNotInterested={onNotInterested}
            />
          </div>
          <NavArrow side="start" disabled={activeIndex === 0 || leaveAnim != null} onClick={onPrev} />
          <NavArrow side="end" disabled={activeIndex >= pool.length - 1 || leaveAnim != null} onClick={onNext} />
          <Strip pool={pool} active={activeIndex} onJump={(i) => jump(i)} />
        </div>
      ) : (
        <NoQueue loading={loading} hasKey={!!settings.tmdbKey} />
      )}
    </main>
  );
}

function NavArrow({ side, disabled, onClick }: { side: "start" | "end"; disabled: boolean; onClick: () => void }) {
  const t = useT();
  const back = side === "start";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={back ? t("Previous") : t("Next")}
      className={`btn btn-icon btn-glass absolute top-[38%] z-20 disabled:pointer-events-none disabled:opacity-0 ${back ? "start-3" : "end-3"}`}
    >
      {back ? <ChevronLeft size={22} strokeWidth={2.2} className="dir-icon" /> : <ChevronRight size={22} strokeWidth={2.2} className="dir-icon" />}
    </button>
  );
}

const centre = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.left + r.width / 2;
};

function Strip({
  pool,
  active,
  onJump,
}: {
  pool: FeedItem[];
  active: number;
  onJump: (i: number) => void;
}) {
  const t = useT();
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const child = el.querySelector<HTMLButtonElement>(`[data-active="true"]`);
    // Only the strip moves: scrollIntoView would take a low window's page along.
    if (child) el.scrollBy({ left: centre(child) - centre(el), behavior: "smooth" });
  }, [active]);
  useEdgeFade(stripRef, true, pool, 64);

  return (
    <div className="relative px-gutter pb-8">
      <div
        ref={stripRef}
        role="group"
        aria-label={t("Queue")}
        className="-mx-3 flex gap-3 overflow-x-auto p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {pool.map((item, i) => {
          const isActive = i === active;
          return (
            <button
              key={`${item.meta.id}-${i}`}
              type="button"
              data-active={isActive}
              aria-label={item.meta.name}
              aria-current={isActive || undefined}
              onClick={() => onJump(i)}
              className={`relative aspect-video w-[clamp(148px,10.5vw,240px)] shrink-0 overflow-hidden rounded-md transition-[transform,opacity] duration-200 hover:scale-[1.03] hover:opacity-100 ${
                isActive ? "outline outline-2 outline-offset-2 outline-ink" : i < active ? "opacity-40" : "opacity-75"
              }`}
            >
              <Poster
                src={item.meta.background ?? item.meta.poster}
                seed={item.meta.id}
                ratio="landscape"
                className="absolute inset-0 rounded-none"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NoQueue({ loading, hasKey }: { loading: boolean; hasKey: boolean }) {
  const t = useT();
  if (loading) {
    return (
      <div className="flex min-h-full flex-col justify-end gap-4 px-gutter pb-8" role="status" aria-label={t("Building tonight's queue…")}>
        <div className="harbor-loading absolute inset-0" />
        <div className="harbor-loading h-4 w-40 rounded-full" />
        <div className="harbor-loading h-16 w-[min(560px,50vw)] rounded-lg" />
        <div className="harbor-loading h-4 w-[min(480px,44vw)] rounded-full" />
        <div className="mt-4 flex gap-3">
          <div className="harbor-loading h-14 w-36 rounded-full" />
          <div className="harbor-loading h-14 w-28 rounded-full" />
        </div>
        <div className="mt-10 flex gap-3 overflow-hidden">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="harbor-loading aspect-video w-[clamp(148px,10.5vw,240px)] shrink-0 rounded-md" />
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="px-gutter pt-24 lg:pt-28">
      <h1 className="page-title text-ink">{t("Discovery Queue")}</h1>
      <div className="empty-state">
        <Clapperboard />
        <h2>{t("Nothing to suggest yet")}</h2>
        <p>
          {hasKey
            ? t("No picks loaded. TMDB might be unreachable.")
            : t("Add a TMDB key in Settings to unlock the full discovery feed.")}
        </p>
      </div>
    </div>
  );
}
