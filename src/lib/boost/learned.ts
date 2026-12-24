/**
 * What playback on this PC has shown about a measured speed: a correction
 * factor, and the loads that failed. Forgotten after a week, so one bad
 * evening (a game in the background, a hot room) never holds a card down, and
 * tied to card, driver and model, so a change of any starts fresh.
 */
import { FACTOR_MAX, FACTOR_MIN, type Step } from "./planner";

const WEEK_MS = 7 * 24 * 3600 * 1000;
/** Something else had the card (a game, a power cut), or it only went over the
 *  user's limit: no reason to hold it down for a week. */
const EVENING_MS = 3 * 3600 * 1000;
const KEY = "harbor.boost.learned.v1";
/** Corrections of the old controller; they only ever went down. */
const OLD_KEYS = ["harbor.boost.speedscale.v2", "harbor.boost.speedscale.v3", "harbor.boost.speedscale.v4"];

type Entry = {
  factor: number;
  at: number;
  failed: Failed[];
};
/** A share of the card that was too much, until when that counts, and under
 *  which GPU limit (null = the card could not keep up). */
type Failed = { share: number; until: number; limit: number | null };
type Store = Record<string, Entry>;

let store: Store | null = null;

function all(): Store {
  if (store) return store;
  store = {};
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k);
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (v && typeof v === "object") store = v as Store;
  } catch {
    /* start empty */
  }
  return store;
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store ?? {}));
  } catch {
    /* kept in memory */
  }
}

function entry(key: string, now: number): Entry | null {
  const e = all()[key];
  return e && Number.isFinite(e.factor) && now - e.at < WEEK_MS ? e : null;
}

/** The part of a key that is not the model or its settings. */
const cardOf = (key: string) => key.split("|").slice(4).join("|");

/** What another model showed on the same card says more than nothing: how much
 *  a measured speed is off by depends on the PC. */
function neighbour(key: string, now: number): Entry | null {
  const card = cardOf(key);
  if (!card) return null;
  const same = Object.keys(all()).filter((k) => cardOf(k) === card).flatMap((k) => entry(k, now) ?? []);
  return same.sort((a, b) => b.at - a.at)[0] ?? null;
}

export function factorOf(key: string, now = Date.now()): number {
  const f = (entry(key, now) ?? neighbour(key, now))?.factor ?? 1;
  return Math.min(FACTOR_MAX, Math.max(FACTOR_MIN, f));
}

export function setFactor(key: string, factor: number, now = Date.now()) {
  all()[key] = { failed: [], ...entry(key, now), factor, at: now };
  save();
}

export function markFailed(key: string, step: Step, limit: number | null, passing = false, now = Date.now()) {
  const e = entry(key, now) ?? { factor: factorOf(key, now), at: now, failed: [] };
  const until = now + (passing ? EVENING_MS : WEEK_MS);
  all()[key] = { ...e, failed: [...running(e, now), { share: step.share, until, limit }].slice(-8) };
  save();
}

const running = (e: Entry | null, now: number) =>
  Array.isArray(e?.failed) ? e.failed.filter((f) => f.share > 0 && f.until > now) : [];

/** Steps as heavy as one that failed here lately. One that only went over the
 *  GPU limit is free again when the user raises the limit. */
export function failedSteps(key: string, limit: number, now = Date.now()): (s: Step) => boolean {
  const failed = running(entry(key, now), now);
  return (s) => failed.some((f) => s.share >= f.share * 0.98 && (f.limit == null || limit <= f.limit));
}

export function forget(key: string) {
  delete all()[key];
  save();
}

const VRR_KEY = "harbor.boost.vrr.v1";

/** Screens whose refresh rate was seen following the video (G-Sync, FreeSync). */
export function isVariable(screen: string, now = Date.now()): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(VRR_KEY) ?? "{}") as Record<string, number>;
    return now - (v[screen] ?? 0) < WEEK_MS;
  } catch {
    return false;
  }
}

export function markVariable(screen: string, now = Date.now()) {
  try {
    const v = JSON.parse(localStorage.getItem(VRR_KEY) ?? "{}") as Record<string, number>;
    localStorage.setItem(VRR_KEY, JSON.stringify({ ...v, [screen]: now }));
  } catch {
    /* found again next time */
  }
}
