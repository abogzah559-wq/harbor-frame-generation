/**
 * Arabic made by translation. Subtitles: subtitles/ai/session.ts decides what
 * to translate, engine.ts when, gemini.ts and google.ts do it. Synopses: here.
 */
import { createGemini, type Gemini } from "./ai/gemini";
import { hashText } from "./ai/models";

export const GEMINI_KEY_URL = "https://aistudio.google.com/apikey";

const SYNOPSIS_SYSTEM = `You translate film, series and anime synopses into natural, fluent Modern Standard Arabic.
Keep the meaning and tone, write names in Arabic letters as Arab fans know them, and keep it about the same length.
Never add notes or quotes. Return a JSON array with exactly one string: the Arabic synopsis.`;
const SYNOPSIS_KEY = "harbor.ai-synopsis.v1";

let client: { key: string; gemini: Gemini } | null = null;

/** One synopsis in Arabic, cached on disk by its text. Null when there is
 *  no key or the request fails; callers keep the original text then. */
export async function translateSynopsisToArabic(key: string, text: string, title = ""): Promise<string | null> {
  const src = text.trim();
  if (!key || !src) return null;
  const id = hashText(src);
  let store: Record<string, string> = {};
  try {
    store = JSON.parse(localStorage.getItem(SYNOPSIS_KEY) ?? "{}");
  } catch {
    store = {};
  }
  if (store[id]) return store[id];
  try {
    if (client?.key !== key) client = { key, gemini: createGemini(key) };
    const out = await client.gemini.single(SYNOPSIS_SYSTEM, title ? `Title: ${title}\n${src}` : src);
    if (!out) return null;
    store[id] = out;
    const entries = Object.entries(store).slice(-300);
    try {
      localStorage.setItem(SYNOPSIS_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      /* ignore */
    }
    return out;
  } catch {
    return null;
  }
}
