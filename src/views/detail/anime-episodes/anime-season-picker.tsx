import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { FitText } from "@/components/fit-text";
import { franchiseTags, type FranchiseEntry } from "@/lib/providers/anime-detail";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";
import { UpcomingBadge } from "../badges";
import { useEscape } from "@/lib/use-escape";
import { menuRight } from "@/lib/menu-right";

function SeasonName({ meta, lines, className }: { meta: Meta; lines?: 2; className?: string }) {
  return (
    <FitText lines={lines} data-no-translate className={className}>
      {useArabicMeta(meta).name}
    </FitText>
  );
}

export function AnimeSeasonPicker({
  franchise,
  currentId,
}: {
  franchise: FranchiseEntry[];
  currentId: string;
}) {
  const t = useT();
  const { openMeta } = useView();
  const [menu, setMenu] = useState<{ right: number; top?: number; bottom?: number; maxH: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = menu != null;
  const matchIdx = franchise.findIndex((f) => f.meta.id === currentId);
  const currentIdx = matchIdx >= 0 ? matchIdx : franchise.findIndex((f) => f.isCurrent);
  const current = franchise[currentIdx];

  useEscape(!!menu, () => setMenu(null));
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      close();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  const openMenu = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const margin = 16;
    const below = window.innerHeight - r.bottom - margin;
    const above = r.top - margin;
    const up = below < 260 && above > below;
    const maxH = Math.max(160, Math.min(0.6 * window.innerHeight, up ? above : below));
    const right = menuRight(r, 360, margin);
    setMenu(
      up
        ? { right, bottom: window.innerHeight - r.top + 8, maxH }
        : { right, top: r.bottom + 8, maxH },
    );
  };

  if (!current) return null;
  const tags = franchiseTags(franchise);
  const positionLabel = tags[currentIdx]?.short ?? t("S{n}", { n: currentIdx + 1 });
  const seasonIdxs = tags.map((tg, i) => (tg?.kind === "season" ? i : -1)).filter((i) => i >= 0);
  const extraIdxs = tags.map((tg, i) => (tg?.kind !== "season" ? i : -1)).filter((i) => i >= 0);
  const renderEntry = (i: number) => {
    const f = franchise[i];
    const isActive = i === currentIdx;
    return (
      <button
        key={f.meta.id}
        onClick={() => {
          if (!isActive) openMeta(f.meta);
          setMenu(null);
        }}
        className={`flex w-full items-start gap-3 px-4 py-3 text-start transition-colors ${
          isActive ? "bg-ink/10 text-ink" : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
        }`}
      >
        <span className="mt-0.5 text-caption text-ink-subtle">{tags[i]?.short ?? `S${i + 1}`}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2 text-label font-medium">
            <SeasonName meta={f.meta} lines={2} />
            {f.isUpcoming && <UpcomingBadge />}
          </span>
          <span className="text-caption text-ink-subtle">
            {f.episodeCount
              ? f.episodeCount === 1
                ? t("{n} ep", { n: f.episodeCount })
                : t("{n} eps", { n: f.episodeCount })
              : ""}
            {f.episodeCount && f.startDate ? "  ·  " : ""}
            {f.startDate ? f.startDate.slice(0, 4) : f.isUpcoming ? t("TBA") : ""}
          </span>
        </div>
      </button>
    );
  };

  return (
    <>
      <button
        ref={btnRef}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => (menu ? setMenu(null) : openMenu())}
        className="btn"
      >
        <span className="text-caption text-ink-subtle">{positionLabel}</span>
        <SeasonName meta={current.meta} className="max-w-[min(380px,32vw)]" />
        {current.isUpcoming && <UpcomingBadge />}
        <ChevronDown
          size={15}
          className={`text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {menu &&
        createPortal(
          <div
            ref={menuRef}
            onMouseDown={(e) => e.stopPropagation()}
            style={{ right: menu.right, top: menu.top, bottom: menu.bottom }}
            className="animate-fade-in fixed z-[200] w-[360px] max-w-[min(360px,calc(100vw-3rem))] overflow-hidden rounded-xl border border-edge-soft bg-canvas py-1.5 shadow-2xl"
          >
            <div className="overflow-y-auto" style={{ maxHeight: menu.maxH }}>
              {seasonIdxs.map(renderEntry)}
              {extraIdxs.length > 0 && (
                <div className="mt-1 border-t border-edge-soft/60 px-4 pb-1.5 pt-2.5 text-caption font-semibold text-ink-subtle">
                  {t("Movies & Specials")}
                </div>
              )}
              {extraIdxs.map(renderEntry)}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
