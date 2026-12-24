/**
 * Thmanyah is the font of the whole interface, and of the subtitles.
 *
 * It ships with the program; a copy installed in Windows is used first. When
 * the user picks another font in the settings, that one draws what it can and
 * Thmanyah stays for the Arabic letters it lacks. Pictures (title logos,
 * covers) are images and stay as they are.
 */

import { measureAll } from "@/lib/fit-text";

/** As declared in index.css: the installed files, else the ones that ship. */
const BUNDLED = "Thmanyah";
/** The family name inside the files, as mpv finds them in the fonts folder. */
const BUNDLED_FILES = "thmanyah serif display";

/** Other cuts of the family people have installed. */
const INSTALLED = [
  "Thmanyah Sans",
  "Thmanyah Sans Regular",
  "Thmanyah Sans Arabic",
  "ThmanyahSans-Regular",
  "thmanyahsans-Regular",
  "Thmanyah Sans 1.1",
  "ThmanyahSans",
  "thmanyahsans",
  "Thmanyah Serif Text",
];

/** Compare text widths against two generic fallbacks: an installed font
 *  changes at least one of them. */
function installed(name: string): boolean {
  if (typeof document === "undefined") return false;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return false;
  const sample = "مرحبا بالعالم Harbor 0123 wmWMlli";
  for (const base of ["monospace", "serif"]) {
    ctx.font = `48px ${base}`;
    const ref = ctx.measureText(sample).width;
    ctx.font = `48px "${name}", ${base}`;
    if (Math.abs(ctx.measureText(sample).width - ref) > 0.5) return true;
  }
  return false;
}

let found: string | undefined;

/** The family name to use in CSS. */
export function thmanyah(): string {
  return (found ??= INSTALLED.find(installed) ?? BUNDLED);
}

/** The family name to give mpv. */
export function thmanyahForMpv(): string {
  const name = thmanyah();
  return name === BUNDLED ? BUNDLED_FILES : name;
}

/** Thmanyah after the first font of a list, before the general fallbacks. */
export function withThmanyah(fonts: string): string {
  const [first, ...rest] = fonts.split(",");
  return [first, ` "${thmanyah()}"`, ...rest].join(",");
}

/**
 * Themes set fonts of their own with !important, so Thmanyah needs a stronger
 * rule. It stands back when the user picked a font.
 */
export function thmanyahEverywhere(on: boolean): void {
  const root = document.documentElement;
  if (!on) {
    root.removeAttribute("data-user-font");
    return;
  }
  if (!document.getElementById("harbor-user-font")) {
    const style = document.createElement("style");
    style.id = "harbor-user-font";
    style.textContent = `
html[data-user-font] body,
html[data-user-font] body *:not(code):not(pre):not(kbd):not(samp):not(.font-mono):not(svg):not(svg *):not([data-own-font]):not([data-own-font] *) {
  font-family: "${thmanyah()}", var(--font-sans) !important;
}
html[data-user-font] body .font-mono, html[data-user-font] body code, html[data-user-font] body pre {
  font-family: var(--font-mono) !important;
}`;
    document.head.appendChild(style);
  }
  root.setAttribute("data-user-font", thmanyah());
}

/** Whether Thmanyah can really be drawn on this PC. */
async function thmanyahWorks(): Promise<boolean> {
  if (thmanyah() !== BUNDLED) return true;
  const faces = await document.fonts.load(`16px "${BUNDLED}"`, "سـ").catch(() => []);
  return faces.some((f) => f.status === "loaded");
}

/** Titles are drawn out (`<Kashida>`) while they are in Thmanyah: other fonts
 *  answer a tatweel with a plain line. */
export async function showKashida(wanted: boolean): Promise<void> {
  const root = document.documentElement;
  const works = wanted && root.hasAttribute("data-user-font") && (await thmanyahWorks());
  root.toggleAttribute("data-title-kashida", works && root.hasAttribute("data-user-font"));
  measureAll();
}
