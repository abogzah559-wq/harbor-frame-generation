import en from "./locales/en";
import ar from "./locales/ar";
import arNames from "./locales/ar-names";
import { getUiLanguage, useUiLanguage } from "./store";
import { isRtl, type UiLanguage } from "./languages";
import { fillAgreement, fillPlurals } from "./plural";

type Vars = Record<string, string | number>;

const catalogs: Record<UiLanguage, Record<string, string>> = { en, ar, pt: ar };

function interpolate(template: string, vars?: Vars): string {
  if (!vars) return template;
  let out = fillAgreement(fillPlurals(template, vars), vars);
  for (const [name, value] of Object.entries(vars)) {
    out = out.split(`{${name}}`).join(String(value));
  }
  return out;
}

function resolve(lang: UiLanguage, key: string): string {
  const all = lang === "en" ? [catalogs.en] : [catalogs[lang], arNames, catalogs.en];
  return all.find((c) => Object.hasOwn(c, key))?.[key] ?? key;
}

export function t(key: string, vars?: Vars): string {
  return interpolate(resolve(getUiLanguage(), key), vars);
}

export function useT(): (key: string, vars?: Vars) => string {
  const lang = useUiLanguage();
  return (key: string, vars?: Vars) => interpolate(resolve(lang, key), vars);
}

export { useUiLanguage, isRtl };
