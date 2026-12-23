import { describe, expect, it } from "vitest";
import { effectiveBinding, eventToBinding, HOTKEYS, matchesWithShift, sharedBindings } from "./hotkeys";

describe("sharedBindings", () => {
  it("finds none in the defaults: every shortcut can run", () => {
    expect([...sharedBindings({}).keys()]).toEqual([]);
  });

  it("names the other shortcut on both sides of a clash", () => {
    const clash = sharedBindings({ playerMute: "f" });
    expect(clash.get("playerMute")?.id).toBe("playerFullscreen");
    expect(clash.get("playerFullscreen")?.id).toBe("playerMute");
    expect(clash.size).toBe(2);
  });

  it("does not mix the player with the rest of the app", () => {
    // Ctrl+0 resets the interface size outside the player and turns Anime4K off inside it
    expect(sharedBindings({ playerAnime4kOff: "ctrl+0" }).size).toBe(0);
  });
});

/** What Windows sends for a key: `code` is the key itself, `key` what it types. */
const press = (code: string, key: string, mods: Partial<Record<"ctrlKey" | "shiftKey" | "altKey", boolean>> = {}) =>
  ({ code, key, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...mods }) as KeyboardEvent;

describe("with the Arabic keyboard on", () => {
  // The Arabic (101) layout, by key: [alone, with Shift]
  const ARABIC: Record<string, [string, string]> = {
    a: ["ش", "\u0650"], b: ["لا", "لآ"], c: ["ؤ", "}"], e: ["ث", "\u064f"], f: ["ب", "["], g: ["ل", "لأ"], h: ["ا", "أ"], i: ["ه", "÷"],
    k: ["ن", "،"], l: ["م", "/"], m: ["ة", "’"], n: ["ى", "آ"], o: ["خ", "×"], p: ["ح", "؛"], r: ["ق", "\u064c"], s: ["س", "\u064d"],
    u: ["ع", "‘"], v: ["ر", "{"], w: ["ص", "\u064b"], x: ["ء", "\u0652"], z: ["ئ", "~"],
  };
  const letters = HOTKEYS.filter((h) => /^[a-z]$/.test(h.defaultBinding));

  it("finds every shortcut on a letter", () => {
    expect(letters.length).toBeGreaterThan(20);
    for (const { id, defaultBinding: letter } of letters) {
      const typed = eventToBinding(press(`Key${letter.toUpperCase()}`, ARABIC[letter][0]));
      expect([id, typed]).toEqual([id, effectiveBinding(id, {})]);
    }
  });

  it("finds the ones on signs, with and without Shift", () => {
    expect(eventToBinding(press("Comma", "و"))).toBe(",");
    expect(eventToBinding(press("Period", "ز"))).toBe(".");
    expect(eventToBinding(press("BracketLeft", "ج"))).toBe("[");
    expect(eventToBinding(press("BracketRight", "د"))).toBe("]");
    expect(eventToBinding(press("Slash", "ظ"))).toBe("/");
    expect(eventToBinding(press("Comma", ",", { shiftKey: true }))).toBe(effectiveBinding("playerFrameBack", {}));
    expect(eventToBinding(press("Period", ".", { shiftKey: true }))).toBe(effectiveBinding("playerFrameForward", {}));
  });

  it("gives the fine step of the subtitle delay with Shift", () => {
    expect(matchesWithShift(press("KeyZ", ARABIC.z[1], { shiftKey: true }), "playerSubDelayDown", {})).toBe(true);
    expect(matchesWithShift(press("KeyX", ARABIC.x[1], { shiftKey: true }), "playerSubDelayUp", {})).toBe(true);
  });

  it("understands a shortcut that was chosen on it", () => {
    expect(effectiveBinding("playerMute", { playerMute: "ت" })).toBe("j");
    expect(effectiveBinding("playerMute", { playerMute: "ctrl+ت" })).toBe("ctrl+j");
  });
});

describe("Shift for another step", () => {
  it("follows volume to the keys it was moved to", () => {
    expect(matchesWithShift(press("ArrowUp", "ArrowUp", { shiftKey: true }), "playerVolumeUp", {})).toBe(true);
    expect(matchesWithShift(press("PageUp", "PageUp", { shiftKey: true }), "playerVolumeUp", { playerVolumeUp: "PageUp" })).toBe(true);
    expect(matchesWithShift(press("ArrowUp", "ArrowUp", { shiftKey: true }), "playerVolumeUp", { playerVolumeUp: "PageUp" })).toBe(false);
  });

  it("leaves a key with Shift to the shortcut that owns it", () => {
    const e = press("ArrowUp", "ArrowUp", { shiftKey: true });
    expect(matchesWithShift(e, "playerVolumeUp", { playerMute: "shift+ArrowUp" })).toBe(false);
  });
});
