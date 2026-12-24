import { Check, X } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { FitText } from "@/components/fit-text";

/** What stands at the top of the player: the window's buttons and the title. */
const TOP_ROW = 76;

/** A menu over the player's bottom row; `right` comes from useMenuSide(). It ends
 *  under the top row, however low the window is. */
export function MenuPanel({
  right,
  tallest = "70vh",
  className,
  children,
}: {
  right: number;
  tallest?: string;
  className: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = panel.current!;
      el.style.maxHeight = `min(${tallest}, ${Math.round(el.getBoundingClientRect().bottom - TOP_ROW)}px)`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [tallest]);
  return (
    <div
      ref={panel}
      dir="rtl"
      style={{ right }}
      className={`absolute bottom-[var(--over-bar,calc(100%+14px))] flex max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-lg border border-edge bg-elevated shadow-[0_24px_60px_-18px_rgba(0,0,0,0.8)] ${className}`}
    >
      {children}
    </div>
  );
}

/** The title row of the menus over the player's bottom row. */
export function MenuHeader({
  title,
  count,
  onClose,
  children,
}: {
  title: string;
  count?: number;
  onClose: () => void;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <header className="flex shrink-0 items-center justify-between border-b border-edge-soft py-2 pe-2 ps-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="text-field font-bold text-ink">{title}</span>
        {!!count && <span className="text-body text-ink-muted">{count}</span>}
      </div>
      <div className="flex items-center gap-1">
        {children}
        <button type="button" onClick={onClose} aria-label={t("Close")} className="btn btn-sm btn-icon btn-quiet">
          <X size={18} strokeWidth={2} />
        </button>
      </div>
    </header>
  );
}

export function PickMark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
        on ? "bg-accent text-canvas" : "border-2 border-edge"
      }`}
    >
      {on && <Check size={12} strokeWidth={3} />}
    </span>
  );
}

/** One choice of a menu where exactly one is on. */
export function PickRow({
  on,
  label,
  hint,
  onClick,
  className = "",
}: {
  on: boolean;
  label: string;
  hint?: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-11 w-full items-center gap-3 rounded-lg px-3 text-start text-label transition-colors ${
        on ? "bg-raised font-semibold text-ink" : "text-ink-muted hover:bg-raised/60 hover:text-ink"
      } ${className}`}
    >
      <PickMark on={on} />
      <FitText className="min-w-0">{label}</FitText>
      {hint && <span className="ms-auto shrink-0 text-body font-normal text-ink-muted">{hint}</span>}
    </button>
  );
}
