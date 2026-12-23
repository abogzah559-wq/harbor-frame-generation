import { afterEach, describe, expect, it, vi } from "vitest";
import { setPlaybackClock } from "@/lib/player/playback-clock";
import { arabicOwnsScreen, lineAt, setLiveCues, setLiveMode, setLivePlayback } from "./live";

afterEach(() => {
  setLiveMode("off");
  vi.useRealTimers();
});

describe("live lines", () => {
  const cues = [{ start: 1, end: 2, text: "أ" }, { start: 1.5, end: 3, text: "ب" }, { start: 5, end: 6, text: "ج" }];
  it("finds the line of a moment and the next change", () => {
    expect(lineAt(cues, 0)).toEqual({ text: "", startSec: 0, next: 1 });
    expect(lineAt(cues, 1.7)).toEqual({ text: "أ\nب", startSec: 1, next: 2 });
    expect(lineAt(cues, 4).next).toBe(5);
    expect(lineAt(cues, 9)).toEqual({ text: "", startSec: 0, next: Infinity });
  });

  it("claims the screen only while it runs", () => {
    vi.useFakeTimers();
    expect(arabicOwnsScreen()).toBe(false);
    setLiveMode("pending");
    setLivePlayback({ playing: true, rate: 1, delaySec: 0 });
    setLiveCues(cues);
    setPlaybackClock(0.9, 0);
    expect(arabicOwnsScreen()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    setPlaybackClock(4, 0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
