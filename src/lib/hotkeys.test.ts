import { describe, expect, it } from "vitest";
import { sharedBindings } from "./hotkeys";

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
