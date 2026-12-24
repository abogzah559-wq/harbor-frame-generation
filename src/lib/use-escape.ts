import { useEffect, useRef, type RefObject } from "react";

type Layer = { close: () => void; page?: RefObject<HTMLElement | null> };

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
function giveBack(from: Element | null) {
  if (!(from instanceof HTMLElement) || from === document.body) return;
  requestAnimationFrame(() => {
    const now = document.activeElement;
    const lost = !now || now === document.body || !!now.closest("[inert]");
    if (lost && from.isConnected && from.checkVisibility({ visibilityProperty: true })) from.focus({ preventScroll: true });
  });
}

/** While `active`, Escape runs `onClose`. The layer opened last gets it first.
 *  Something that is part of a page, not above it, passes its element as `page`. */
export function useEscape(active: boolean, onClose: () => void, page?: RefObject<HTMLElement | null>) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!active) return;
    const layer: Layer = { close: () => latest.current(), page };
    const from = document.activeElement;
    if (layers.length === 0) window.addEventListener("keydown", onKey, true);
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (layers.length === 0) window.removeEventListener("keydown", onKey, true);
      giveBack(from);
    };
  }, [active, page]);
}
