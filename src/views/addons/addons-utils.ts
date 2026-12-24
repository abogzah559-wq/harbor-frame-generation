import type { ResolvedAddon } from "@/lib/addons-store/store";
import { t } from "@/lib/i18n";

/** What an addon gives and for what, as its manifest says it. */
const WORDS: Record<string, string> = {
  stream: "Sources",
  meta: "Details",
  catalog: "Catalogs",
  subtitles: "Subtitles",
  addon_catalog: "Addons",
  movie: "Movies",
  series: "Series",
  channel: "Channels",
  tv: "Live TV",
  anime: "Anime",
  events: "Live events",
};
const word = (s: string): string => (WORDS[s.toLowerCase()] ? t(WORDS[s.toLowerCase()]) : s);

export function resourceLabels(rs: NonNullable<ResolvedAddon["manifest"]>["resources"] | undefined): string[] {
  return (rs ?? []).map((r) => word(typeof r === "string" ? r : r.name));
}

export const typeLabels = (types: string[] | undefined): string[] => (types ?? []).map(word);

export function subtitleFromManifest(r: ResolvedAddon): string {
  const m = r.manifest;
  if (!m) return t("Loading…");
  if (m.description) return m.description.split(/[.\n]/)[0]?.slice(0, 90) ?? "";
  const labels = resourceLabels(m.resources);
  return labels.join(" · ");
}

export function idOf(r: ResolvedAddon): string {
  return r.manifest?.id ?? r.curated?.id ?? r.transportUrl;
}

export function nameOf(r: ResolvedAddon): string {
  return r.manifest?.name ?? r.curated?.name ?? t("Untitled addon");
}

export function addonKey(r: ResolvedAddon): string {
  return idOf(r) + ":" + r.transportUrl;
}

export async function withMinDuration<T>(promise: Promise<T> | T, minMs: number): Promise<T> {
  const [result] = await Promise.all([
    Promise.resolve(promise),
    new Promise<void>((r) => setTimeout(r, minMs)),
  ]);
  return result;
}
