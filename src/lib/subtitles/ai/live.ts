/**
 * What the player shows of the running translation. The lines live here and
 * not only in the player's subtitle file, so new ones appear without
 * reloading anything.
 */
import { useSyncExternalStore } from "react";
import { getPlaybackPosition, subscribePlaybackClock } from "@/lib/player/playback-clock";
import type { ArabicCue } from "./engine";

/**
 * "off": the player's own subtitle is shown. "pending": Arabic is on its way
 * and nothing else may be shown. "on": our track is the selected one.
 */
export type LiveMode = "off" | "pending" | "on";
export type LiveLine = { mode: LiveMode; text: string; startSec: number };

let mode: LiveMode = "off";
let cues: ArabicCue[] = [];
let delaySec = 0;
let speed = 0; // 0 while paused
let line: LiveLine = { mode, text: "", startSec: 0 };
let timer: ReturnType<typeof setTimeout> | null = null;
let unsubscribeClock: (() => void) | null = null;
const listeners = new Set<() => void>();

export function lineAt(list: ArabicCue[], sec: number): { text: string; startSec: number; next: number } {
  const now = list.filter((c) => c.start <= sec && c.end > sec);
  let next = Infinity;
  for (const c of list) {
    if (c.start > sec) {
      next = Math.min(next, c.start);
      break;
    }
    if (c.end > sec) next = Math.min(next, c.end);
  }
  return { text: now.map((c) => c.text).join("\n"), startSec: now[0]?.start ?? 0, next };
}

function refresh() {
  if (timer) clearTimeout(timer);
  timer = null;
  let shown = { text: "", startSec: 0 };
  if (mode !== "off") {
    const sec = getPlaybackPosition() - delaySec;
    const at = lineAt(cues, sec);
    shown = at;
    // The clock moves in steps; a line that begins between two is shown on time.
    const wait = speed > 0 ? ((at.next - sec) / speed) * 1000 : Infinity;
    if (wait < 400) timer = setTimeout(() => apply(lineAt(cues, at.next + 0.001)), wait);
  }
  apply(shown);
}

function apply(next: { text: string; startSec: number }) {
  if (line.mode === mode && line.text === next.text && line.startSec === next.startSec) return;
  line = { mode, text: next.text, startSec: next.startSec };
  listeners.forEach((l) => l());
}

export function setLiveCues(next: ArabicCue[]) {
  cues = next;
  refresh();
}

export function setLiveMode(next: LiveMode) {
  if (mode === next) return;
  mode = next;
  if (mode === "off") {
    unsubscribeClock?.();
    unsubscribeClock = null;
  } else {
    unsubscribeClock ??= subscribePlaybackClock(refresh);
  }
  refresh();
}

export function setLivePlayback(next: { playing: boolean; rate: number; delaySec: number }) {
  speed = next.playing ? next.rate : 0;
  delaySec = next.delaySec;
  refresh();
}

/** True while no other subtitle may be chosen automatically. */
export function arabicOwnsScreen(): boolean {
  return mode !== "off";
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useLiveArabic(): LiveLine {
  return useSyncExternalStore(subscribe, () => line);
}

export function useArabicOwnsScreen(): boolean {
  return useSyncExternalStore(subscribe, arabicOwnsScreen);
}
