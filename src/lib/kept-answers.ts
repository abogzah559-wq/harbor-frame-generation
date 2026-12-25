/**
 * What the services say about a title, kept on this machine: its page is there at
 * once the next time, also after a restart. An answer that is no longer new is
 * shown all the same and asked for again behind it; who shows it hears when the
 * new one says something else (`onNewAnswer`).
 */
import { useEffect, useState } from "react";
import { diskStore } from "./disk-store";
import { registerEvictable } from "./maintenance";
import { registerCache } from "./memory-profiler";

type Answer = { value: unknown; at: number };

/** As new as can be: not asked again. */
const NEW_MS = 2 * 60 * 60 * 1000;
/** Older than this it is only shown when the service cannot be asked. */
const OLD_MS = 45 * 24 * 60 * 60 * 1000;
const IN_MEMORY = 160;

const disk = diskStore<Answer>("harbor-answers", {
  bytes: 90 * 1024 * 1024,
  entries: 5000,
  one: 3 * 1024 * 1024,
  size: ({ value }) => JSON.stringify(value).length,
  whole: (kept) => typeof (kept as Answer | undefined)?.at === "number",
});
const memory = new Map<string, Answer>();
const asked = new Map<string, Promise<unknown>>();
const listeners = new Set<() => void>();

registerCache("answers:open", () => memory.size);
registerEvictable("answers", (aggressive) => {
  if (aggressive) memory.clear();
});

const idle = (work: () => void) =>
  typeof requestIdleCallback === "function" ? requestIdleCallback(work, { timeout: 4000 }) : setTimeout(work, 200);

function remember(key: string, answer: Answer): void {
  memory.delete(key);
  memory.set(key, answer);
  for (const [oldest] of memory) {
    if (memory.size <= IN_MEMORY) break;
    memory.delete(oldest);
  }
}

/** Asks, once for all who want to know at the same time. */
function askNow<T>(key: string, ask: () => Promise<T | null>, before?: Answer): Promise<T | null> {
  const same = asked.get(key);
  if (same) return same as Promise<T | null>;
  const answer = (async () => {
    const value = await ask();
    // "Nothing" may only mean that the service had a bad moment.
    if (value === null || value === undefined) return null;
    const kept = { value, at: Date.now() };
    remember(key, kept);
    idle(() => {
      void disk.write(key, kept);
      if (before && JSON.stringify(before.value) !== JSON.stringify(value)) for (const tell of [...listeners]) tell();
    });
    return value;
  })().finally(() => asked.delete(key));
  asked.set(key, answer);
  return answer;
}

/**
 * The answer that is kept under `key`, else that of `ask`. Null and a rejection
 * are passed on and not kept, unless there is an old answer to give instead.
 * What comes back is shared: it is not to be changed.
 *
 * `latest`: for what is reckoned from an answer and not shown again when a newer
 * one comes, such as which episode is next. Asked first, and the kept one only
 * stands in when nothing comes.
 */
export async function kept<T>(key: string, ask: () => Promise<T | null>, latest = false): Promise<T | null> {
  const known = memory.get(key) ?? (await disk.read(key));
  if (!known) return askNow(key, ask);
  if (!memory.has(key)) remember(key, known);
  const age = Date.now() - known.at;
  if (age < NEW_MS) return known.value as T;
  if (age < OLD_MS && !latest) {
    askNow(key, ask, known).catch(() => {});
    return known.value as T;
  }
  return (await askNow(key, ask, known).catch(() => null)) ?? (known.value as T);
}

/** Calls back when an answer that was given has been replaced by another one. */
export function onNewAnswer(tell: () => void): () => void {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

/** Goes up when answers have been replaced: what was made of them is to be made again. */
export function useNewAnswers(): number {
  const [round, setRound] = useState(0);
  useEffect(() => {
    // Those of one page come in one after the other.
    let timer = 0;
    const stop = onNewAnswer(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRound((n) => n + 1), 500);
    });
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, []);
  return round;
}
