/** Status shown in the player, and the few signals the player sends here. */
import { useSyncExternalStore } from "react";
import type { TrackInfo } from "@/lib/player/bridge";
import { randomUuid } from "@/lib/uuid";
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

/** Arabic is wanted and not on the screen yet: it comes by itself. */
export const arabicOnItsWay = (phase: SubsPhase) => phase === "looking" || phase === "reading" || phase === "translating" || phase === "waiting";

export type SubsState = {
  phase: SubsPhase;
  engine: "gemini" | "google";
  problem: Problem | null;
  progress: number;
  usage: Usage;
  /** What the viewer pressed that keeps automatic Arabic away: none, or another subtitle. */
  choice: "off" | "other" | null;
};

const IDLE: SubsState = { phase: "idle", engine: "gemini", problem: null, progress: 0, usage: noUsage, choice: null };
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
  /** "Back to automatic Arabic" was pressed. */
  | { type: "automatic" }
  /**
   * The viewer chose a subtitle, or none. Only the code behind a press sends
   * this: a track that is selected in any other way is nobody's choice.
   */
  | { type: "picked"; off: boolean; ours: boolean; track?: Partial<TrackInfo> }
  /** A press is being carried out: until `on` is false, nothing else is selected. */
  | { type: "hold"; id: string; on: boolean }
  /** Addons have answered and their subtitles were added. */
  | { type: "searched"; url: string };

const handlers = new Set<(s: Signal) => void>();
/** The answer can come before anyone listens. */
let searchedUrl: string | null = null;
const holds = new Set<string>();
export function sendSubsSignal(s: Signal) {
  if (s.type === "searched") searchedUrl = s.url;
  if (s.type === "hold") holds[s.on ? "add" : "delete"](s.id);
  handlers.forEach((h) => h(s));
}
export const alreadySearched = (url: string) => searchedUrl === url;
export function forgetSearch() {
  searchedUrl = null;
}
export const subsHeld = () => holds.size > 0;
/** While the viewer adds or edits a subtitle. Call the answer when that is over. */
export function holdSubs(): () => void {
  const id = randomUuid();
  sendSubsSignal({ type: "hold", id, on: true });
  return () => sendSubsSignal({ type: "hold", id, on: false });
}
/** A window that closed in the middle never says that it is over. */
export function forgetHolds() {
  for (const id of [...holds]) sendSubsSignal({ type: "hold", id, on: false });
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
