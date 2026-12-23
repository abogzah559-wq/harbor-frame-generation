/** Status shown in the player, and the few signals the player sends here. */
import { useSyncExternalStore } from "react";
import type { Problem } from "./engine";
import { noUsage, type Usage } from "./gemini";

export type SubsPhase =
  | "idle"
  | "looking" // waiting for a subtitle to translate
  | "reading"
  | "translating"
  | "ready"
  | "waiting" // no translator answers
  | "images" // only picture subtitles
  | "nothing"; // no subtitle at all

export type SubsState = {
  phase: SubsPhase;
  engine: "gemini" | "google";
  problem: Problem | null;
  progress: number;
  usage: Usage;
};

const IDLE: SubsState = { phase: "idle", engine: "gemini", problem: null, progress: 0, usage: noUsage };
let state = IDLE;
const listeners = new Set<() => void>();

export function setSubsState(next: Partial<SubsState> | null) {
  const s = next ? { ...state, ...next } : IDLE;
  const same = (Object.keys(s) as (keyof SubsState)[]).every((k) => s[k] === state[k]);
  if (same) return;
  state = s;
  listeners.forEach((l) => l());
}

export function useSubsState(): SubsState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export type Signal =
  /** "Translate to Arabic" was pressed. */
  | { type: "translate" }
  /** The viewer chose a subtitle, or none, in the menu or with the keyboard. */
  | { type: "picked"; off: boolean; ours: boolean; id?: string }
  /** Addons have answered and their subtitles were added. */
  | { type: "searched"; url: string };

const handlers = new Set<(s: Signal) => void>();
/** The answer can come before anyone listens. */
let searchedUrl: string | null = null;
export function sendSubsSignal(s: Signal) {
  if (s.type === "searched") searchedUrl = s.url;
  handlers.forEach((h) => h(s));
}
export const alreadySearched = (url: string) => searchedUrl === url;
export function forgetSearch() {
  searchedUrl = null;
}
export function onSubsSignal(cb: (s: Signal) => void): () => void {
  handlers.add(cb);
  return () => void handlers.delete(cb);
}

/** Set while a translation runs: finishes the file for uses that need all of it. */
let finish: ((limitMs: number) => Promise<void>) | null = null;
export function setFinishArabic(f: typeof finish) {
  finish = f;
}
/** Resolves at once when our translation is not the one on screen, and after `limitMs` at the latest. */
export async function finishArabicFile(limitMs: number): Promise<void> {
  await finish?.(limitMs);
}
