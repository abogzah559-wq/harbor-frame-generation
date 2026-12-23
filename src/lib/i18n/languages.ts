// Harbor is Arabic only. "en" stays in the type for old saved settings,
// which are read and then switched to Arabic.
export type UiLanguage = "en" | "ar" | "pt";

export function isRtl(_lang: UiLanguage): boolean {
  return true;
}
