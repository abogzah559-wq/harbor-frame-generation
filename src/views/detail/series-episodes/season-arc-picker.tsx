import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FitText } from "@/components/fit-text";
import { useT } from "@/lib/i18n";
import { NewBadge } from "../badges";
import { useEscape } from "@/lib/use-escape";
import { menuRight } from "@/lib/menu-right";

export type PickerItem = {
  key: string;
  name: string;
  count: number;
  year?: string;
  from?: string;
  to?: string;
  isNew?: boolean;
  extra?: boolean;
};

type MenuPos = { right: number; top?: number; bottom?: number; maxH: number };

export function SeasonArcPicker({
  items,
  activeKey,
  onSelect,
  mode,
  onModeChange,
}: {
  items: PickerItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  mode?: "seasons" | "arcs";
  onModeChange?: (m: "seasons" | "arcs") => void;
}) {
  const t = useT();
  const [menu, setMenu] = useState<MenuPos | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = items.find((i) => i.key === activeKey) ?? items[0];
  const open = menu != null;
  // The badge of the season on show already says it.
  const hasUnseenNew = !open && !current?.isNew && items.some((i) => i.isNew && i.key !== activeKey);
  const mainItems = items.filter((i) => !i.extra);
  const extraItems = items.filter((i) => i.extra);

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
    const up = below < 240 && above > below;
    const maxH = Math.min(0.6 * window.innerHeight, up ? above : below);
    const right = menuRight(r, 360, margin);
    setMenu(
      up
        ? { right, bottom: window.innerHeight - r.top + 8, maxH }
        : { right, top: r.bottom + 8, maxH },
    );
  };

  const renderRow = (item: PickerItem) => {
    const isActive = item.key === activeKey;
    return (
      <button
        key={item.key}
        onClick={() => {
          onSelect(item.key);
          setMenu(null);
        }}
        className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start transition-colors ${
          isActive ? "bg-ink/10 text-ink" : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
        }`}
      >
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center gap-2 text-label font-medium">
            <FitText lines={2}>{item.name}</FitText>
            {item.isNew && <NewBadge />}
          </span>
          <span className="text-caption text-ink-subtle">
            {item.count === 1
              ? t("{n} episode", { n: item.count })
              : t("{n} episodes", { n: item.count })}
            {item.year &&` · ${item.year}`}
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
        className="relative flex h-10 items-center gap-2 rounded-full border border-edge-soft bg-canvas/90 ps-4 pe-3 text-label font-medium text-ink transition-colors hover:bg-canvas/100"
      >
        <FitText className="max-w-[min(340px,30vw)]">{current?.name ?? t("Seasons")}</FitText>
        {current?.isNew && <NewBadge />}
        <ChevronDown
          size={15}
          className={`text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
        {hasUnseenNew && (
          <span className="pointer-events-none absolute -end-0.5 -top-0.5 flex h-2.5 w-2.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-accent/60" />
            <span className="relative h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-canvas" />
          </span>
        )}
      </button>
      {menu &&
        createPortal(
          <div
            ref={menuRef}
            onMouseDown={(e) => e.stopPropagation()}
            style={{ right: menu.right, top: menu.top, bottom: menu.bottom }}
            className="animate-fade-in fixed z-[200] w-[360px] overflow-hidden rounded-xl border border-edge-soft bg-canvas py-1.5 shadow-2xl"
          >
            {mode && onModeChange && (
              <div className="flex items-center gap-1 border-b border-edge-soft/60 px-2 pb-2 pt-1">
                {(["seasons", "arcs"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => onModeChange(m)}
                    className={`h-8 flex-1 rounded-full px-3 text-label font-medium transition-colors ${
                      mode === m ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {m === "seasons" ? t("Seasons") : t("Arcs")}
                  </button>
                ))}
              </div>
            )}
            <div className="overflow-y-auto" style={{ maxHeight: menu.maxH }}>
              {mainItems.map(renderRow)}
              {extraItems.length > 0 && (
                <div className="mt-1 border-t border-edge-soft/60 px-4 pb-1.5 pt-2.5 text-caption font-semibold text-ink-subtle">
                  {t("Movies & Specials")}
                </div>
              )}
              {extraItems.map(renderRow)}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
