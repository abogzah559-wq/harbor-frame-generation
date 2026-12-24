import type { Meta } from "@/lib/cinemeta";
import type { Settings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";

export function normalizeLangCode(s: string): string {
  const lower = s.trim().toLowerCase();
  if (lower === "jp") return "ja";
  const nameToCode: Record<string, string> = {
    english: "en", portuguese: "pt", spanish: "es", french: "fr",
    german: "de", italian: "it", japanese: "ja", korean: "ko",
    chinese: "zh", russian: "ru", hindi: "hi", arabic: "ar",
    dutch: "nl", polish: "pl", turkish: "tr", swedish: "sv",
    norwegian: "no", danish: "da", finnish: "fi", czech: "cs",
    hungarian: "hu", romanian: "ro", hebrew: "he", thai: "th",
    vietnamese: "vi", ukrainian: "uk",
  };
  if (nameToCode[lower]) return nameToCode[lower];
  return lower.slice(0, 2);
}

/** The languages the viewer watches in: chosen for sources, then for audio. Japanese counts for anime only. */
export function wantedLangs(settings: Settings, meta: Pick<Meta, "id">): string[] {
  const anime = /^(kitsu|mal):/.test(meta.id ?? "");
  const all = [...(settings.preferredLanguages ?? []), ...(settings.preferredAudioLangs ?? []), ...(anime ? ["Japanese"] : [])];
  const byCode = new Map<string, string>();
  for (const lang of all) {
    const code = normalizeLangCode(lang);
    if ((anime || code !== "ja") && !byCode.has(code)) byCode.set(code, lang);
  }
  return [...byCode.values()];
}

export function streamMatchesLangs(s: ScoredStream, prefs: string[]): boolean {
  if (s.audioLanguages.length === 0) return true;
  if (s.audioLanguages.includes("Multi")) return true;
  return s.audioLanguages.some((l) =>
    prefs.some(
      (p) => l.toLowerCase() === p.toLowerCase() || l.toLowerCase().startsWith(p.toLowerCase()),
    ),
  );
}
