import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FitText } from "@/components/fit-text";
import { useT } from "@/lib/i18n";
import { menuRight } from "@/lib/menu-right";
import { useEscape } from "@/lib/use-escape";

type MenuPos = { right: number; top?: number; bottom?: number; maxH: number };

const MARGIN = 16;
/** between the button and the list */
const GAP = 8;

/** The button that names the season on show, and the list that opens under it, or
 *  above it when there is less than `room` below. */
export function SeasonMenu({
  label,
  badge,
  dot,
  width = 360,
  room = 240,
  className = "",
  children,
}: {
  label: string;
  badge?: ReactNode;
  /** something new is in the list */
  dot?: boolean;
  width?: number;
  room?: number;
  className?: string;
  /** its long part takes what is left of the height: `min-h-0 overflow-y-auto` */
  children: (close: () => void) => ReactNode;
}) {
  const t = useT();
  const [menu, setMenu] = useState<MenuPos | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = menu != null;
  const close = () => setMenu(null);

  useEscape(open, close);
  useEffect(() => {
    if (!open) return;
    const onScroll = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    const rows = menuRef.current!;
    const current = rows.querySelector<HTMLElement>('[aria-current="true"]') ?? rows.querySelector("button");
    current?.scrollIntoView({ block: "nearest" });
    current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const openMenu = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - GAP - MARGIN;
    const above = r.top - GAP - MARGIN;
    const up = below < room && above > below;
    const maxH = Math.min(0.6 * window.innerHeight, up ? above : below);
    const right = menuRight(r, width);
    setMenu(up ? { right, bottom: window.innerHeight - r.top + GAP, maxH } : { right, top: r.bottom + GAP, maxH });
  };

  return (
    <>
      <button
        ref={btnRef}
        aria-expanded={open}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => (menu ? close() : openMenu())}
        className="relative flex h-10 items-center gap-2 rounded-full border border-edge-soft bg-canvas/90 ps-4 pe-3 text-label font-medium text-ink transition-colors hover:bg-canvas/100"
      >
        <FitText className="max-w-[min(340px,30vw)]">{label}</FitText>
        {badge}
        <ChevronDown
          size={15}
          className={`text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
        {dot && !open && (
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
            data-season-menu
            role="dialog"
            aria-modal="true"
            aria-label={t("Seasons")}
            onMouseDown={(e) => e.stopPropagation()}
            style={{ right: menu.right, top: menu.top, bottom: menu.bottom, maxHeight: menu.maxH, width }}
            className={`animate-fade-in fixed z-[200] flex flex-col overflow-hidden [&_button]:-outline-offset-2 rounded-xl border border-edge-soft bg-canvas shadow-2xl ${className}`}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  );
}
