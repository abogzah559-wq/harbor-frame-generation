import en from "./locales/en";
import ar from "./locales/ar";
import arNames from "./locales/ar-names";
import { getUiLanguage, useUiLanguage } from "./store";
import { isRtl, LANGUAGES, type UiLanguage } from "./languages";
import { fillPlurals } from "./plural";

type Vars = Record<string, string | number>;

const catalogs: Record<UiLanguage, Record<string, string>> = { en, ar, pt: ar };

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  let out = fillPlurals(template, vars);
  for (const [name, value] of Object.entries(vars)) {
    out = out.split(`{${name}}`).join(String(value));
  }
  return out;
}

function resolve(lang: UiLanguage, key: string): string {
  const active = catalogs[lang]?.[key];
  if (active !== undefined) return active;
  if (lang !== "en" && arNames[key] !== undefined) return arNames[key];
  const fallback = catalogs.en[key];
  if (fallback !== undefined) return fallback;
  return key;
}

export function t(key: string, vars?: Vars): string {
  return interpolate(resolve(getUiLanguage(), key), vars);
}

export function useT(): (key: string, vars?: Vars) => string {
  const lang = useUiLanguage();
  return (key: string, vars?: Vars) => interpolate(resolve(lang, key), vars);
}

export { useUiLanguage, isRtl, LANGUAGES };
