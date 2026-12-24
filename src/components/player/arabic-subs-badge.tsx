import { useEffect, useRef, useState } from "react";
import { Languages, Loader2, TriangleAlert } from "lucide-react";
import { useT } from "@/lib/i18n";
import { hasArabicLetters } from "@/lib/subtitles/ai/lines";
import { useSubsState, type SubsState } from "@/lib/subtitles/ai/state";

const NEWS_MS = 4500;

type T = ReturnType<typeof useT>;

/** The state of the Arabic translation in words. */
export function subsStateText(s: SubsState, t: T): string | null {
  if (s.phase === "idle") return null;
  if (s.phase === "images") return t("This file's subtitles are pictures and cannot be translated");
  if (s.phase === "nothing") return t("No subtitle was found to translate");
  if (s.problem === "google-busy") return t("The translation service is not answering, trying again…");
  if (s.problem === "bad-key") return t("The Gemini key was rejected, continuing with Google");
  if (s.problem === "quota") return t("Gemini's free limit is used up for now, continuing with Google");
  if (s.problem === "gemini-busy") return t("Gemini is not answering, continuing with Google");
  if (s.phase === "ready") return t("Arabic by {name}", { name: s.engine === "gemini" ? "Gemini" : "Google" });
  if (s.phase === "translating") return t("Translating to Arabic…");
  return t("Preparing Arabic subtitles…");
}

/** Shown with the controls, and for a moment when something is new. */
export function ArabicSubsBadge({ chromeVisible }: { chromeVisible: boolean }) {
  const t = useT();
  const s = useSubsState();
  const text = subsStateText(s, t);
  const told = useRef(new Set<string>());
  const [news, setNews] = useState(false);
  useEffect(() => {
    if (s.phase === "idle") {
      told.current.clear();
      setNews(false);
      return;
    }
    if (!text || told.current.has(text)) {
      setNews(false);
      return;
    }
    told.current.add(text);
    setNews(true);
    const timer = window.setTimeout(() => setNews(false), NEWS_MS);
    return () => window.clearTimeout(timer);
  }, [text, s.phase]);

  if (!text) return null;
  const problem = s.problem !== null || s.phase === "images" || s.phase === "nothing";
  const busy = !problem && s.phase !== "ready";
  const Icon = problem ? TriangleAlert : busy ? Loader2 : Languages;
  return (
    <div
      role="status"
      // the player itself is laid out left to right
      dir={hasArabicLetters(text) ? "rtl" : "ltr"}
      // z-10: under the menus of the bar, which reach up here in a low window
      className={`pointer-events-none absolute left-1/2 top-[5.75rem] z-10 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-edge-soft bg-canvas/85 px-3 py-1.5 text-body font-semibold text-ink/85 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)] transition-opacity duration-300 ${chromeVisible || news ? "opacity-100" : "opacity-0"}`}
    >
      <Icon size={13} className={`shrink-0 text-accent ${busy ? "animate-spin" : ""}`} />
      <span>{text}</span>
    </div>
  );
}
