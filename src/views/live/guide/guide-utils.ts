import { formatDate } from "@/lib/i18n";
export const PX_PER_MIN = 5;
export const PX_PER_MS = PX_PER_MIN / 60_000;
/** The width of the channel column until the user drags it: a wide window has room for long names. */
export const channelColPx = () => Math.round(Math.min(440, Math.max(300, window.innerWidth * 0.17)));
export const ROW_HEIGHT_PX = 76;
export const RULER_HEIGHT_PX = 56;
export const SLOT_MIN = 30;
export const SLOT_PX = SLOT_MIN * PX_PER_MIN;
export const WINDOW_HOURS = 8;
export const WINDOW_PX = WINDOW_HOURS * 60 * PX_PER_MIN;

export function startOfWindow(nowMs: number, paddingBeforeMinutes = 60): number {
  const slotMs = 30 * 60_000;
  const aligned = Math.floor((nowMs - paddingBeforeMinutes * 60_000) / slotMs) * slotMs;
  return aligned;
}

export function formatTimeLabel(ms: number): string {
  return formatDate(ms, { hour: "numeric", minute: "2-digit" });
}

export function clampDuration(startMs: number, endMs: number, windowStart: number, windowEnd: number): {
  visibleStart: number;
  visibleEnd: number;
} | null {
  const visibleStart = Math.max(startMs, windowStart);
  const visibleEnd = Math.min(endMs, windowEnd);
  if (visibleEnd <= visibleStart) return null;
  return { visibleStart, visibleEnd };
}
