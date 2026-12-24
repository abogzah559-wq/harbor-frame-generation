import { useEffect, useRef, type RefObject } from "react";

type Layer = {
  close: () => void;
  page?: RefObject<HTMLElement | null>;
  /** where the focus was before it opened, and before what it was opened from */
  from: Element[];
};

const BACK_KEYCODES = new Set([27, 4, 461, 10009, 166]);
const BACK_KEYS = new Set(["Escape", "Esc", "BrowserBack", "GoBack", "Back"]);

/** Escape, or the back button of a remote control. */
export function isBackKey(e: KeyboardEvent): boolean {
  return BACK_KEYS.has(e.key) || BACK_KEYCODES.has(e.keyCode);
}

const layers: Layer[] = [];

/** The layer Escape belongs to now. Pages stay mounted for a while after the
 *  viewer leaves them; what such a page had open must not take the key. */
const top = () => layers.filter((l) => !l.page || !!l.page.current?.checkVisibility({ visibilityProperty: true })).at(-1);

/** True while a dialog or a pop-over is waiting for Escape: "back" belongs to it, not to the page. */
export function hasOpenLayer(): boolean {
  return !!top();
}

function onKey(e: KeyboardEvent) {
  if (!isBackKey(e)) return;
  // an open drop-down list inside the dialog closes itself first
  if (e.target instanceof HTMLElement && e.target.matches('[role="combobox"][aria-haspopup="listbox"][aria-expanded="true"]')) return;
  const layer = top();
  if (!layer) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  layer.close();
}

/** What was closed took the focus with it: it goes back to where it was before. */
function giveBack(from: Element[]) {
  requestAnimationFrame(() => {
    const now = document.activeElement;
    if (now && now !== document.body && !now.closest("[inert]")) return;
    const back = from.find((el) => el !== document.body && el.isConnected && el.checkVisibility({ visibilityProperty: true }));
    if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  });
}

/** While `active`, Escape runs `onClose`. The layer opened last gets it first.
 *  Something that is part of a page, not above it, passes its element as `page`. */
export function useEscape(active: boolean, onClose: () => void, page?: RefObject<HTMLElement | null>) {
  const latest = useRef(onClose);
  latest.current = onClose;
  // Read while it is being drawn: a field of its own may take the focus right
  // after that. What it was opened from can be a menu that closes with it.
  const from = useRef<Element[]>([]);
  const was = useRef(false);
  if (active && !was.current) {
    from.current = [document.activeElement, ...(layers.at(-1)?.from ?? [])].filter((el) => el !== null);
  }
  was.current = active;
  useEffect(() => {
    if (!active) return;
    const layer: Layer = { close: () => latest.current(), page, from: from.current };
    if (layers.length === 0) window.addEventListener("keydown", onKey, true);
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (layers.length === 0) window.removeEventListener("keydown", onKey, true);
      giveBack(layer.from);
    };
  }, [active, page]);
}
