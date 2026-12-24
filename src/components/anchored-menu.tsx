import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useEscape } from "@/lib/use-escape";

/** between the button and its menu, and between a menu and the window's edge */
const GAP = 6;
const EDGE = 8;

/** A menu that belongs to a button but lies above everything. It opens below it,
 *  above it where there is more room, and the two share their right edge. It is
 *  at least as wide as the button; `width` makes it wider, `fit` as wide as its
 *  longest line. `--menu-room` is the height it can have. */
export function AnchoredMenu({
  anchorRef,
  open,
  onClose,
  width = 0,
  fit = false,
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  width?: number;
  fit?: boolean;
  children: ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const place = useRef(() => {});
  place.current = () => {
    const menu = menuRef.current;
    const button = anchorRef.current?.getBoundingClientRect();
    if (!menu || !button) return;
    menu.style[fit ? "minWidth" : "width"] = `${Math.max(button.width, width)}px`;
    const below = window.innerHeight - button.bottom - GAP - EDGE;
    const above = button.top - GAP - EDGE;
    menu.style.setProperty("--menu-room", `${Math.max(below, above)}px`);
    const height = menu.offsetHeight;
    const up = height > below && above > below;
    menu.style.setProperty("--menu-room", `${up ? above : below}px`);
    menu.style.top = `${up ? button.top - GAP - Math.min(height, above) : button.bottom + GAP}px`;
    const w = menu.offsetWidth;
    menu.style.left = `${Math.max(EDGE, Math.min(button.right - w, window.innerWidth - w - EDGE))}px`;
  };

  useEscape(open, onClose);
  // on every drawing: what is in the menu may have grown
  useLayoutEffect(() => {
    if (open) place.current();
  });
  useEffect(() => {
    if (!open) return;
    const move = () => place.current();
    window.addEventListener("resize", move);
    window.addEventListener("scroll", move, true);
    const menu = menuRef.current;
    if (menu && !menu.contains(document.activeElement)) {
      const current = menu.querySelector<HTMLElement>('[aria-current="true"]');
      current?.scrollIntoView({ block: "nearest" });
      const first = menu.querySelector<HTMLElement>("input") ?? current ?? menu.querySelector<HTMLElement>("button:not([disabled])");
      first?.focus({ preventScroll: true });
    }
    return () => {
      window.removeEventListener("resize", move);
      window.removeEventListener("scroll", move, true);
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <>
      <div className="fixed inset-0 z-[300]" onMouseDown={onClose} />
      <div ref={menuRef} role="dialog" aria-modal="true" className={`fixed z-[310] ${fit ? "w-max max-w-[calc(100vw-16px)]" : ""}`}>
        {children}
      </div>
    </>,
    document.body,
  );
}
