import { thmanyah, thmanyahForMpv } from "@/lib/user-font";

/** "inter" is the stored name of the default choice, which is Thmanyah. */
export const SUB_FONTS = [
  { id: "inter", label: "Thmanyah" },
  { id: "system", label: "System" },
  { id: "rounded", label: "Rounded" },
  { id: "serif", label: "Serif" },
  { id: "arabic", label: "Arabic" },
] as const;

/** Subtitle font for CSS. Fonts without Arabic letters are followed by one that has them. */
export function subFontCss(id: string | undefined): string {
  if (id?.startsWith("custom:")) return `"harbor-font-${id.slice("custom:".length)}", "${thmanyah()}", system-ui, sans-serif`;
  switch (id) {
    case "system":
      return '"Segoe UI", system-ui, sans-serif';
    case "serif":
      return '"Times New Roman", Georgia, serif';
    case "rounded":
      return '"SF Pro Rounded", "Nunito", "Quicksand", "Dubai", "Segoe UI", system-ui, sans-serif';
    case "arabic":
      return '"Noto Sans Arabic", "Sakkal Majalla", "Segoe UI", system-ui, sans-serif';
    default:
      return `"${thmanyah()}", "Inter", system-ui, sans-serif`;
  }
}

/** The same for mpv, which takes one family and finds missing letters itself. */
export function subFontMpv(id: string): string {
  switch (id) {
    case "arabic":
      return "Noto Sans Arabic";
    case "system":
    case "rounded":
      return "Segoe UI";
    case "serif":
      return "Times New Roman";
    default:
      return thmanyahForMpv();
  }
}
