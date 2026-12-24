/**
 * Google Translate without a key. Lines go as separate values of one request,
 * so each translation comes back in its own place. The free service refuses
 * bursts (429): few requests at a time, a pause after a refusal, and a second
 * address before giving up.
 */
import { safeFetch } from "@/lib/safe-fetch";
import { tidyArabic } from "./lines";

export type Post = (url: string, form: string) => Promise<{ status: number; body: string }>;

const post: Post = async (url, form) => {
  const res = await safeFetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: form,
  });
  return { status: res.status, body: await res.text() };
};

const ADDRESSES = [
  "https://translate.googleapis.com/translate_a/t?client=gtx",
  "https://clients5.google.com/translate_a/t?client=dict-chrome-ex",
];
const MAX_LINES = 60;
const MAX_CHARS = 4000;
const PARALLEL = 2;
const FIRST_PAUSE_MS = 15_000;
const LONGEST_PAUSE_MS = 5 * 60_000;

/** One translation per line; null where the answer cannot be used. */
export function parseGoogle(body: string, count: number): (string | null)[] | null {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;
  // One line with a detected language may come as ["text", "en"].
  const items = count === 1 && typeof data[0] === "string" ? [data[0]] : data;
  if (items.length !== count) return null;
  return items.map((it) => {
    const s = Array.isArray(it) ? it[0] : it;
    return typeof s === "string" && s.trim() ? s : null;
  });
}

export function createGoogle(send: Post = post, now: () => number = Date.now) {
  const rest = ADDRESSES.map(() => ({ until: 0, pause: FIRST_PAUSE_MS }));
  let active = 0;
  const queue: (() => void)[] = [];
  const slot = async <T>(job: () => Promise<T>): Promise<T> => {
    if (active >= PARALLEL) await new Promise<void>((r) => queue.push(r));
    active++;
    try {
      return await job();
    } finally {
      active--;
      queue.shift()?.();
    }
  };

  async function request(lines: string[], from: string): Promise<(string | null)[] | null> {
    const form = lines.map((l) => `q=${encodeURIComponent(l)}`).join("&");
    for (let i = 0; i < ADDRESSES.length; i++) {
      if (rest[i].until > now()) continue;
      try {
        const res = await send(`${ADDRESSES[i]}&sl=${from}&tl=ar`, form);
        const out = res.status === 200 ? parseGoogle(res.body, lines.length) : null;
        if (out) {
          rest[i].pause = FIRST_PAUSE_MS;
          return out;
        }
        console.warn(`[ai-sub] google ${i + 1} refused: ${res.status}`);
      } catch (e) {
        console.warn(`[ai-sub] google ${i + 1} unreachable: ${String(e).slice(0, 80)}`);
      }
      rest[i].until = now() + rest[i].pause;
      rest[i].pause = Math.min(rest[i].pause * 2, LONGEST_PAUSE_MS);
    }
    return null;
  }

  return {
    /** 0 when a request can go now, else how long every address still rests. */
    restingMs: () => Math.max(0, Math.min(...rest.map((r) => r.until)) - now()),
    /** Null when the service did not answer; null items where a line failed.
     *  `wanted` is asked again before each request leaves the queue. */
    async translate(lines: string[], from = "auto", wanted = () => true): Promise<(string | null)[] | null> {
      const groups: string[][] = [[]];
      let size = 0;
      for (const l of lines) {
        const g = groups[groups.length - 1];
        if (g.length > 0 && (g.length >= MAX_LINES || size + l.length > MAX_CHARS)) {
          groups.push([l]);
          size = l.length;
        } else {
          g.push(l);
          size += l.length;
        }
      }
      const done = await Promise.all(groups.map((g) => slot(async () => (wanted() ? request(g, from) : null))));
      if (done.every((d) => d == null)) return null;
      return done.flatMap((d, i) => (d ?? groups[i].map(() => null)).map((t) => (t == null ? null : tidyArabic(t))));
    },
  };
}

export type Google = ReturnType<typeof createGoogle>;
