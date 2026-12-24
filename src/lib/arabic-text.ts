/**
 * Arabic for the short English texts of a title: its name, the names of its
 * episodes and what happens in them. Free Google Translate, no key needed.
 * Texts asked for together go out in one request, and what came back is kept.
 */
import { useEffect, useState } from "react";
import { safeFetch } from "@/lib/safe-fetch";
import { atMost } from "@/lib/at-most";
import { whenIdle } from "@/lib/when-idle";

const ARABIC_RX = /[؀-ۿ]/;

export function hasArabic(text: string | undefined | null): boolean {
  return !!text && ARABIC_RX.test(text);
}

/** Google refuses who asks too much, for a while: every question more makes it longer. */
const REFUSED_MS = 5 * 60 * 1000;
let refusedUntil = 0;
const AT_ONCE = 3;
const inTurn = atMost(AT_ONCE);

/** Free Google Translate (no key). Returns null when it can't be reached. */
export function googleTranslate(text: string, target: "ar" | "en"): Promise<string | null> {
  return inTurn(() => askGoogle(text.trim(), target));
}

async function askGoogle(q: string, target: "ar" | "en"): Promise<string | null> {
  if (!q || Date.now() < refusedUntil) return null;
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${target}&dt=t&q=` +
      encodeURIComponent(short(q));
    const res = await safeFetch(url);
    // It refuses with a page that says "Sorry", not always with an error.
    if (res.status === 429 || /html/.test(res.headers?.get("content-type") ?? "")) refusedUntil = Date.now() + REFUSED_MS;
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const out = (data[0] as unknown[])
      .map((part) => (Array.isArray(part) && typeof part[0] === "string" ? part[0] : ""))
      .join("")
      .trim();
    return out || null;
  } catch {
    return null;
  }
}

/** The texts travel in the address, where a Japanese letter takes nine places. */
const MAX_LENGTH = 7000;
const TEXTS_PER_REQUEST = 25;

const lengthOf = (text: string) => encodeURIComponent(text).length;

function short(text: string): string {
  let out = text;
  while (lengthOf(out) > MAX_LENGTH) out = [...out].slice(0, Math.floor(([...out].length * MAX_LENGTH) / lengthOf(out))).join("");
  return out;
}

type Job = { text: string; done: (out: string | null) => void };
let waiting: Job[] = [];
let timer = 0;

/** Many short texts go out in one translation request instead of one each. */
export function translateBatched(text: string): Promise<string | null> {
  return new Promise((done) => {
    waiting.push({ text: text.replace(/\s*\n\s*/g, " "), done });
    if (!timer) timer = window.setTimeout(flush, 120);
  });
}

function flush(): void {
  timer = 0;
  const jobs = waiting;
  waiting = [];
  while (jobs.length > 0) {
    const chunk = [jobs.shift()!];
    let length = lengthOf(chunk[0].text);
    while (jobs.length > 0 && chunk.length < TEXTS_PER_REQUEST && length + lengthOf(jobs[0].text) + 3 <= MAX_LENGTH) {
      length += lengthOf(jobs[0].text) + 3;
      chunk.push(jobs.shift()!);
    }
    void (async () => {
      const out = await googleTranslate(chunk.map((j) => j.text).join("\n"), "ar");
      const lines = out ? out.split("\n") : [];
      if (lines.length === chunk.length) {
        chunk.forEach((j, k) => j.done(lines[k].trim() || null));
        return;
      }
      // Lines merged or the service failed: one by one.
      for (const j of chunk) j.done(out == null ? null : await googleTranslate(j.text, "ar"));
    })();
  }
}

const STORE_KEY = "harbor.ar-text.v1";
const MAX_KEPT_CHARS = 600_000;

let kept: Map<string, string> | null = null;
let saving = false;
const asked = new Map<string, Promise<void>>();

function load(): Map<string, string> {
  if (kept) return kept;
  kept = new Map();
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) kept = new Map(Object.entries(JSON.parse(raw) as Record<string, string>));
  } catch {
    /* start empty */
  }
  return kept;
}

function save(): void {
  saving = false;
  let room = MAX_KEPT_CHARS;
  // The newest are at the end.
  const newest = [...load()].reverse().filter(([k, v]) => (room -= k.length + v.length) > 0);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(newest.reverse())));
  } catch {
    /* storage full; what is in memory still works this session */
  }
}

function keep(text: string, arabic: string): void {
  load().set(text, arabic);
  if (saving) return;
  saving = true;
  window.setTimeout(() => whenIdle(save), 1500);
}

function ask(text: string): Promise<void> {
  let job = asked.get(text);
  if (!job) {
    job = translateBatched(text).then((out) => {
      // A name that stays as it is ("M*A*S*H") is an answer too.
      if (out != null) keep(text, hasArabic(out) ? out : text);
      asked.delete(text);
    });
    asked.set(text, job);
  }
  return job;
}

/** The kept translation of a text, if there is one. */
export function keptArabic(text: string): string | undefined {
  return load().get(text);
}

/** Has a short text translated and kept, unless it is already. */
export function translateOnce(text: string): Promise<void> {
  return load().has(text) ? Promise.resolve() : ask(text);
}

const NUMBER_ONLY = /^(?:episode|ep\.?|e|الحلقة|حلقة)?\s*#?\s*\d+$/i;

/** An episode called "Episode 4" has no name: it is counted in Arabic where it is shown. */
export function realEpisodeName(name: string | null | undefined): string {
  const n = name?.trim() ?? "";
  return NUMBER_ONLY.test(n) ? "" : n;
}

type EpisodeTexts = { name?: string | null; title?: string | null; overview?: string | null; synopsis?: string | null };
const FIELDS = ["name", "title", "overview", "synopsis"] as const;

const missingOf = (texts: string[]) => texts.filter((text) => text && !hasArabic(text) && !load().has(text));

/** Asks for the names and stories of episodes that are about to be shown. */
export function translateAhead(episodes: EpisodeTexts[]): void {
  for (const text of missingOf(episodes.flatMap(textsOf))) void ask(text);
}

/** How long English is held back while its translation is on the way. */
const HOLD_MS = 3000;

/** An episode with its name and story in Arabic. `waiting`: they are still
 *  English and their translation is on the way; see `untilArabic`. */
export function useArabicEpisode<T extends EpisodeTexts | null | undefined>(episode: T): T & { waiting?: boolean } {
  const texts = textsOf(episode);
  const key = texts.join("\n");
  const [shown, show] = useState("");
  const [, bump] = useState(0);
  const missing = missingOf(texts);
  useEffect(() => {
    if (missing.length === 0) return;
    let alive = true;
    const enough = window.setTimeout(show, HOLD_MS, key);
    void Promise.all(missing.map(ask)).then(() => {
      window.clearTimeout(enough);
      if (!alive) return;
      show(key);
      bump((n) => n + 1);
    });
    return () => {
      alive = false;
      window.clearTimeout(enough);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const now = arabicEpisodeNow(episode);
  return now && missing.length > 0 && shown !== key ? { ...now, waiting: true } : (now as T & { waiting?: boolean });
}

/** For the place of a text: it keeps its room, and comes in once it is Arabic. */
export const untilArabic = (waiting: boolean | undefined): string => (waiting ? "opacity-0" : "transition-opacity duration-200");

/** A paragraph too long for one request, cut where a sentence ends. */
function pieces(paragraph: string): string[] {
  if (lengthOf(paragraph) <= MAX_LENGTH) return [paragraph];
  const end = paragraph.lastIndexOf(". ", paragraph.length / 2);
  return end < 0 ? [paragraph] : [...pieces(paragraph.slice(0, end + 1)), ...pieces(paragraph.slice(end + 2))];
}

/** A longer text in Arabic, such as the life of an actor: every paragraph is
 *  asked for by itself, since one request carries only so much. `wanted` holds
 *  it back until then. */
export function useArabicText(text: string, wanted = true): string {
  const parts = hasArabic(text) ? [] : text.split(/\n+/).map((p) => p.trim()).filter(Boolean).flatMap(pieces);
  const [, bump] = useState(0);
  useEffect(() => {
    const missing = wanted ? parts.filter((p) => !load().has(p)) : [];
    if (missing.length === 0) return;
    let alive = true;
    void Promise.all(missing.map(ask)).then(() => alive && bump((n) => n + 1));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, wanted]);
  return parts.length > 0 && parts.every((p) => load().has(p)) ? parts.map((p) => load().get(p)).join("\n") : text;
}

/** The same with what is known now, for handing an episode on. */
export function arabicEpisodeNow<T extends EpisodeTexts | null | undefined>(episode: T): T {
  if (!episode) return episode;
  const out = { ...episode } as NonNullable<T> & EpisodeTexts;
  textsOf(episode).forEach((text, i) => {
    if (typeof episode[FIELDS[i]] === "string") out[FIELDS[i]] = load().get(text) ?? text;
  });
  return out;
}

function textsOf(episode: EpisodeTexts | null | undefined): string[] {
  return FIELDS.map((f) => (f === "name" || f === "title" ? realEpisodeName(episode?.[f]) : (episode?.[f]?.trim() ?? "")));
}
