import { useEffect, useRef } from "react";

type Layer = { close: () => void };

const BACK_KEYCODES = new Set([27, 4, 461, 10009, 166]);
const BACK_KEYS = new Set(["Escape", "Esc", "BrowserBack", "GoBack", "Back"]);

/** Escape, or the back button of a remote control. */
export function isBackKey(e: KeyboardEvent): boolean {
  return BACK_KEYS.has(e.key) || BACK_KEYCODES.has(e.keyCode);
}

const layers: Layer[] = [];

/** True while a dialog or a pop-over is waiting for Escape: "back" belongs to it, not to the page. */
export function hasOpenLayer(): boolean {
  return layers.length > 0;
}

function onKey(e: KeyboardEvent) {
  if (!isBackKey(e)) return;
  // an open drop-down list inside the dialog closes itself first
  if (e.target instanceof HTMLElement && e.target.matches('[role="combobox"][aria-haspopup="listbox"][aria-expanded="true"]')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  layers.at(-1)?.close();
}

/** While `active`, Escape runs `onClose`. The layer opened last gets it first. */
export function useEscape(active: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!active) return;
    const layer: Layer = { close: () => latest.current() };
    if (layers.length === 0) window.addEventListener("keydown", onKey, true);
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (layers.length === 0) window.removeEventListener("keydown", onKey, true);
    };
  }, [active]);
}
