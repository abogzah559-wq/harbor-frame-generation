/**
 * Whether each debrid subscription still runs. A valid key says nothing about
 * that: after the last paid day the key goes on working and nothing plays.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { Account, DebridResult, DebridSlug, DebridStore } from "./types";

export type DebridState =
  | "active"
  /** Paid once, the last day has passed. */
  | "expired"
  /** An account that was never paid for, on a service that then plays nothing. */
  | "none"
  /** The service does not know this key. */
  | "badKey"
  /** Not asked yet, or no answer. Treated as running. */
  | "unknown";

export type DebridStatus = {
  state: DebridState;
  /** Last paid day, seconds since 1970. */
  until?: number;
  checkedAt: number;
  /** Tells whether the key is still the one that was checked; not the key. */
  keyTag: string;
};

export type DebridStatuses = Partial<Record<DebridSlug, DebridStatus>>;

const STORE = "harbor.debrid.status.v1";
const FRESH_MS = 6 * 60 * 60 * 1000;
/** A subscription that ended is looked at more often: it may be renewed. */
const FRESH_ENDED_MS = 10 * 60 * 1000;

export function judge(r: DebridResult<Account>, now = Date.now()): { state: DebridState; until?: number } {
  if (!r.ok) {
    if (r.code === "not-premium") return { state: "expired" };
    return { state: r.code === "unauthorized" ? "badKey" : "unknown" };
  }
  const { premium, premiumUntil: until, slug } = r.data;
  if (premium) return { state: "active", until };
  if (until && until * 1000 <= now) return { state: "expired", until };
  // TorBox has a free plan that plays, within limits.
  return { state: slug === "tb" ? "active" : "none" };
}

/** Servers of this service can play. Only a clear "no" hides them. */
export function plays(s: DebridStatus | undefined): boolean {
  return s?.state !== "expired" && s?.state !== "none" && s?.state !== "badKey";
}

export function isFresh(s: DebridStatus | undefined, keyTag: string, now = Date.now()): boolean {
  if (!s || s.keyTag !== keyTag || s.state === "unknown") return false;
  // The last paid day passed since the last look.
  if (s.state === "active" && s.until && s.until * 1000 <= now && s.checkedAt < s.until * 1000) return false;
  const age = now - s.checkedAt;
  return age >= 0 && age < (s.state === "active" ? FRESH_MS : FRESH_ENDED_MS);
}

export function tagOf(key: string): string {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

let current: DebridStatuses = read();
const listeners = new Set<() => void>();
/** By service and key: a key that was just replaced must not wait for the old one's answer. */
const asking = new Map<string, Promise<void>>();

function read(): DebridStatuses {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function set(slug: DebridSlug, status: DebridStatus): void {
  current = { ...current, [slug]: status };
  try {
    localStorage.setItem(STORE, JSON.stringify(current));
  } catch {}
  for (const l of listeners) l();
}

/** Ask the service, unless a recent answer for the same key is known. */
export function checkDebrid(client: DebridStore, key: string, force = false): Promise<void> {
  const keyTag = tagOf(key);
  if (!force && isFresh(current[client.slug], keyTag)) return Promise.resolve();
  const what = `${client.slug}:${keyTag}`;
  const running = asking.get(what);
  if (running) return running;
  const ask = client
    .account(AbortSignal.timeout(15_000))
    .catch((): DebridResult<Account> => ({ ok: false, code: "network", status: 0 }))
    .then((r) => {
      const next = { ...judge(r), checkedAt: Date.now(), keyTag };
      const known = current[client.slug];
      // No answer says nothing new about a subscription that was known.
      if (next.state === "unknown" && known?.keyTag === keyTag) return;
      set(client.slug, next);
    })
    .finally(() => asking.delete(what));
  asking.set(what, ask);
  return ask;
}

export function useDebridStatuses(): DebridStatuses {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}

/** Keep the answers recent while the app runs. */
export function useDebridChecks(clients: Array<{ client: DebridStore; key: string }>): void {
  useEffect(() => {
    const look = () => clients.forEach(({ client, key }) => void checkDebrid(client, key));
    const first = window.setTimeout(look, 3000);
    const again = window.setInterval(look, FRESH_ENDED_MS);
    window.addEventListener("focus", look);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(again);
      window.removeEventListener("focus", look);
    };
  }, [clients]);
}
