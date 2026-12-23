/** Pure parts of the drop-down: which option a key leads to, and where the list opens. */

export type ListOption = { label: string; disabled?: boolean };

/** The next enabled option from `from` in steps of `step`; stays put at the ends. */
export function moveActive(options: readonly ListOption[], from: number, step: number): number {
  const dir = step < 0 ? -1 : 1;
  const last = options.length - 1;
  let target = Math.max(0, Math.min(last, from + step));
  while (target >= 0 && target <= last && options[target].disabled) target += dir;
  if (target < 0 || target > last) {
    // nothing enabled further on: the nearest enabled one on the way back
    target = Math.max(0, Math.min(last, from + step));
    while (target >= 0 && target <= last && options[target].disabled) target -= dir;
  }
  return target < 0 || target > last ? from : target;
}

export function firstEnabled(options: readonly ListOption[]): number {
  return options.findIndex((o) => !o.disabled);
}

export function lastEnabled(options: readonly ListOption[]): number {
  for (let i = options.length - 1; i >= 0; i--) if (!options[i].disabled) return i;
  return -1;
}

/** Letters compared the way people type them: no diacritics, one alef, no leading "ال". */
export function searchable(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .trim();
}

/**
 * Type-ahead. `typed` is everything typed in the last moments; the same letter
 * pressed again walks through the options that start with it.
 * Returns -1 when nothing matches.
 */
export function typeAhead(options: readonly ListOption[], typed: string, from: number): number {
  const wanted = searchable(typed);
  if (!wanted) return -1;
  const repeated = [...wanted].every((c) => c === wanted[0]);
  const needle = repeated ? wanted[0] : wanted;
  // one letter moves on from the current option, a longer word may stay on it
  const start = repeated ? from + 1 : from;
  const count = options.length;
  for (let i = 0; i < count; i++) {
    const at = (((start + i) % count) + count) % count;
    if (options[at].disabled) continue;
    const label = searchable(options[at].label);
    if (label.startsWith(needle) || label.replace(/^ال/, "").startsWith(needle)) return at;
  }
  return -1;
}

export type Placement = { left: number; width: number; maxHeight: number; top?: number; bottom?: number };

const GAP = 6;
const MARGIN = 8;

/** Below the field when the list fits there, above it when there is more room above. */
export function placeList(
  anchor: { left: number; right: number; top: number; bottom: number },
  wanted: { width: number; height: number },
  view: { width: number; height: number },
  rtl: boolean,
): Placement {
  const width = Math.min(Math.max(anchor.right - anchor.left, wanted.width), view.width - MARGIN * 2);
  const start = rtl ? anchor.right - width : anchor.left;
  const left = Math.max(MARGIN, Math.min(start, view.width - MARGIN - width));
  const below = view.height - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - GAP - MARGIN;
  const up = wanted.height > below && above > below;
  const maxHeight = Math.max(88, Math.min(wanted.height, up ? above : below));
  return up
    ? { left, width, maxHeight, bottom: view.height - anchor.top + GAP }
    : { left, width, maxHeight, top: anchor.bottom + GAP };
}
