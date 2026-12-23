import { ArrowDownToLine, Bookmark, Check, Layers, MoreHorizontal, Pause, Play, RotateCw, Star, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Meta } from "@/lib/cinemeta";
import { activeDownloadFor, cancelDownload, pauseDownload, resumeDownload, useDownloads } from "@/lib/download/downloads-store";
import { useView } from "@/lib/view";
import { useT } from "@/lib/i18n";
import { AddToListMenu } from "@/components/lists/add-to-list-menu";
import type { ListItemInput } from "@/lib/custom-lists";
import { AnilistMenuItems, MalMenuItems, SimklMenuItems, TraktMenuItems } from "./overflow-sync-items";
import { PreviewIcon } from "./preview-icon";
import { useEscape } from "@/lib/use-escape";

const CIRCLES_SAVED_ESTIMATE = 132;
const EDGE = 40;

export function useHeroActionOverflow(rowRef: RefObject<HTMLDivElement | null>, deps: unknown[]) {
  const [stage, setStage] = useState(0);
  const stageRef = useRef(0);
  const widthsRef = useRef<[number, number]>([0, 0]);

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const section = row.closest("section");
    const measure = () => {
      const r = rowRef.current;
      const sec = r?.closest("section");
      if (!r || !sec) return;
      const row = r.getBoundingClientRect();
      const awards = sec.querySelector("[data-hero-awards]")?.getBoundingClientRect();
      const page = sec.getBoundingClientRect();
      const rtl = getComputedStyle(r).direction === "rtl";
      // From where the buttons begin to the awards, or to the page's other margin.
      const available = rtl
        ? row.right - (awards ? awards.right : page.left + EDGE) - 16
        : (awards ? awards.left : page.right - EDGE) - row.left - 16;
      const boxes = [...r.children].map((c) => c.getBoundingClientRect()).filter((b) => b.width > 0);
      const taken = boxes.length ? Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left)) : 0;
      const cur = stageRef.current;
      if (cur === 0) widthsRef.current[0] = taken;
      if (cur === 1) widthsRef.current[1] = taken;
      const w0 = widthsRef.current[0];
      const w1 = widthsRef.current[1] || (w0 ? Math.max(0, w0 - CIRCLES_SAVED_ESTIMATE) : 0);
      const next = w0 === 0 || w0 <= available ? 0 : w1 <= available ? 1 : 2;
      if (next !== stageRef.current) {
        stageRef.current = next;
        setStage(next);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    if (section) ro.observe(section);
    const mo = new MutationObserver(measure);
    if (section) mo.observe(section, { childList: true, subtree: true });
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, deps);

  return stage;
}

export function HeroActionOverflow({
  meta,
  isFav,
  onToggleFavorite,
  hasTrailer,
  onTrailer,
  canDownload,
  showWatched = false,
  onWatched,
  watchedMark = false,
  showSync = false,
  inWatchlist = false,
  onToggleWatchlist,
  listItem = null,
  simkl = null,
  anilist = null,
  mal = null,
}: {
  meta: Meta;
  isFav: boolean;
  onToggleFavorite: () => void;
  hasTrailer: boolean;
  onTrailer: () => void;
  canDownload: boolean;
  showWatched?: boolean;
  onWatched?: () => void;
  watchedMark?: boolean;
  showSync?: boolean;
  inWatchlist?: boolean;
  onToggleWatchlist?: () => void;
  listItem?: ListItemInput | null;
  simkl?: { harborId: string; type: "movie" | "series" } | null;
  anilist?: { harborId: string } | null;
  mal?: { harborId: string } | null;
}) {
  const t = useT();
  const { openPicker } = useView();
  useDownloads();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [listMenu, setListMenu] = useState(false);

  const dl = canDownload ? activeDownloadFor(meta.id, null, null) : null;
  const downloading = dl?.status === "downloading";
  const paused = dl?.status === "paused";
  const done = dl?.status === "done";
  const failed = dl?.status === "error";
  const pct = Math.round((dl?.ratio ?? 0) * 100);

  useEscape(!!menu, () => setMenu(null));
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    // the page moving away from under the menu, not the menu's own list
    const onScroll = (e: Event) => {
      if (e.target !== menuRef.current) close();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [menu]);

  const openMenu = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    setMenu({
      x: Math.max(8, Math.min(document.dir === "rtl" ? window.innerWidth - r.right : r.left, window.innerWidth - 280)),
      y: r.bottom + 8,
    });
  };
  // Its height is known once it is drawn: with no room below the button it opens above it.
  useLayoutEffect(() => {
    const btn = btnRef.current?.getBoundingClientRect();
    const height = menuRef.current?.offsetHeight ?? 0;
    if (!menu || !btn || menu.y + height <= window.innerHeight - 12) return;
    const y = Math.max(12, Math.min(btn.top - 8 - height, window.innerHeight - 12 - height));
    if (y !== menu.y) setMenu({ x: menu.x, y });
  }, [menu]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={t("More actions")}
        title={t("More")}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => (menu ? setMenu(null) : openMenu())}
        className="btn btn-lg btn-icon btn-glass relative"
      >
        <MoreHorizontal size={20} strokeWidth={1.9} />
        {isFav && <span className="absolute end-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-accent" />}
      </button>
      {menu &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ insetInlineStart: menu.x, top: menu.y }}
            onMouseDown={(e) => e.stopPropagation()}
            className="fixed z-[320] flex max-h-[min(70vh,480px)] w-max min-w-[224px] max-w-[272px] flex-col overflow-y-auto rounded-xl border border-edge bg-elevated p-1 shadow-[0_18px_50px_-15px_rgba(0,0,0,0.7)] animate-popover-in"
          >
            {showSync && (
              <>
                <Item
                  icon={
                    inWatchlist ? (
                      <Check size={14} strokeWidth={2.4} />
                    ) : (
                      <Bookmark size={14} strokeWidth={2} />
                    )
                  }
                  label={inWatchlist ? t("In Watchlist") : t("Add to Watchlist")}
                  active={inWatchlist}
                  onClick={() => {
                    onToggleWatchlist?.();
                    setMenu(null);
                  }}
                />
                {simkl && (
                  <SimklMenuItems
                    harborId={simkl.harborId}
                    type={simkl.type}
                    onAction={() => setMenu(null)}
                  />
                )}
                {anilist && (
                  <AnilistMenuItems harborId={anilist.harborId} onAction={() => setMenu(null)} />
                )}
                {mal && <MalMenuItems harborId={mal.harborId} onAction={() => setMenu(null)} />}
                <TraktMenuItems
                  harborId={meta.id}
                  type={meta.type === "series" ? "series" : "movie"}
                  onAction={() => setMenu(null)}
                />
                <div className="my-1 h-px bg-edge-soft" />
              </>
            )}
            <Item
              icon={
                <Star
                  size={14}
                  strokeWidth={isFav ? 0 : 2}
                  fill={isFav ? "currentColor" : "none"}
                />
              }
              label={isFav ? t("Favorited") : t("Favorite")}
              active={isFav}
              onClick={() => {
                onToggleFavorite();
                setMenu(null);
              }}
            />
            {listItem && (
              <Item
                icon={<Layers size={14} strokeWidth={2} />}
                label={t("Add to list")}
                onClick={() => {
                  setMenu(null);
                  setListMenu(true);
                }}
              />
            )}
            {showWatched && (
              <Item
                icon={<Check size={14} strokeWidth={2.4} />}
                label={watchedMark ? t("Marked watched") : t("Mark watched")}
                active={watchedMark}
                onClick={() => {
                  onWatched?.();
                  setMenu(null);
                }}
              />
            )}
            {hasTrailer && (
              <Item
                icon={<PreviewIcon size={14} />}
                label={t("Watch trailer")}
                onClick={() => {
                  onTrailer();
                  setMenu(null);
                }}
              />
            )}
            {canDownload && (
              <>
                {downloading ? (
                  <Item
                    icon={<Pause size={14} strokeWidth={2.2} />}
                    label={t("Downloading {pct}%  ·  pause", { pct })}
                    onClick={() => {
                      if (dl) pauseDownload(dl.id);
                      setMenu(null);
                    }}
                  />
                ) : paused ? (
                  <Item
                    icon={<Play size={14} strokeWidth={2.2} />}
                    label={t("Paused  ·  resume")}
                    onClick={() => {
                      if (dl) void resumeDownload(dl.id);
                      setMenu(null);
                    }}
                  />
                ) : (
                  <Item
                    icon={
                      done ? (
                        <Check size={14} strokeWidth={2.4} />
                      ) : failed ? (
                        <RotateCw size={14} strokeWidth={2.2} />
                      ) : (
                        <ArrowDownToLine size={14} strokeWidth={2} />
                      )
                    }
                    label={
                      done
                        ? t("Saved offline")
                        : failed
                          ? t("Retry download")
                          : t("Download for offline")
                    }
                    active={done}
                    onClick={() => {
                      openPicker(meta, undefined, { intent: "download" });
                      setMenu(null);
                    }}
                  />
                )}
                {downloading && (
                  <Item
                    icon={<X size={14} strokeWidth={2.2} />}
                    label={t("Cancel download")}
                    onClick={() => {
                      if (dl) cancelDownload(dl.id);
                      setMenu(null);
                    }}
                  />
                )}
                {paused && (
                  <Item
                    icon={<X size={14} strokeWidth={2.2} />}
                    label={t("Cancel download")}
                    onClick={() => {
                      if (dl) cancelDownload(dl.id);
                      setMenu(null);
                    }}
                  />
                )}
              </>
            )}
          </div>,
          document.body,
        )}
      {listItem && (
        <AddToListMenu
          item={listItem}
          anchorRef={btnRef}
          open={listMenu}
          onClose={() => setListMenu(false)}
        />
      )}
    </>
  );
}

function Item({
  icon,
  label,
  onClick,
  active,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={`flex min-h-9 items-center gap-2.5 rounded-lg px-3 text-start text-label transition-colors hover:bg-raised ${
        active ? "text-accent" : "text-ink"
      }`}
    >
      <span className={active ? "text-accent" : "text-ink-muted"}>{icon}</span>
      {label}
    </button>
  );
}
