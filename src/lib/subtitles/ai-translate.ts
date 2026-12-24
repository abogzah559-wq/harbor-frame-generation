/**
 * Arabic made by translation. Subtitles: subtitles/ai/session.ts decides what
 * to translate, engine.ts when, gemini.ts and google.ts do it. Synopses: here.
 */
import { createGemini, type Gemini } from "./ai/gemini";

export const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

const SYNOPSIS_SYSTEM = `You translate film, series and anime synopses into natural, fluent Modern Standard Arabic.
Keep the meaning and tone, write names in Arabic letters as Arab fans know them, and keep it about the same length.
Never add notes or quotes. Return a JSON array with exactly one string: the Arabic synopsis.`;

let client: { key: string; gemini: Gemini } | null = null;

/** One synopsis in Arabic (lib/arabic-meta.ts keeps it). Null when there is no
 *  key or the request fails. */
export async function translateSynopsisToArabic(key: string, text: string, title = ""): Promise<string | null> {
  const src = text.trim();
  if (!key || !src) return null;
  try {
    if (client?.key !== key) client = { key, gemini: createGemini(key) };
    return (await client.gemini.single(SYNOPSIS_SYSTEM, title ? `Title: ${title}\n${src}` : src)) || null;
  } catch {
    return null;
  }
}
