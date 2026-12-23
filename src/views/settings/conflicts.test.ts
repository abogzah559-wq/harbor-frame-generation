import { describe, expect, it } from "vitest";
import ar from "@/lib/i18n/locales/ar";
import { mergeMpvOptions } from "@/lib/player/mpv-tuning";
import { DEFAULT } from "@/lib/settings/defaults";
import type { Settings } from "@/lib/settings";
import { decodingConflict, motionConflict, rtxConflict, subtitleNotes, svpActive, svpNote } from "./conflicts";

const make = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT, ...patch });
const svp: Partial<Settings> = { playerSvp: true, svpVpyPath: "C:/svp/harbor.vpy", svpScope: "all" };

describe("conflicts between settings", () => {
  it("says nothing while nothing overrides anything", () => {
    const s = make();
    expect([decodingConflict(s, false), motionConflict(s, false), rtxConflict(s)]).toEqual([{}, {}, {}]);
    expect(svpNote(s, true)).toBeUndefined();
    expect(subtitleNotes(s)).toEqual({});
  });

  it("treats SVP as on only when its script exists", () => {
    expect(svpActive(make({ playerSvp: true, svpVpyPath: "" }))).toBe(false);
    expect(svpActive(make(svp))).toBe(true);
  });

  it("locks decoding exactly when SVP's own line comes last", () => {
    const s = make({ ...svp, mpvHwdec: "off" });
    const hwdec = (mergeMpvOptions(s, true) ?? "").split("\n").filter((l) => l.startsWith("hwdec="));
    expect(hwdec).toEqual(["hwdec=no", "hwdec=auto-copy"]);
    expect(decodingConflict(s, false).lock).toBeTruthy();
    expect(decodingConflict(make({ ...svp, svpScope: "anime" }), false)).toEqual({ note: expect.any(String) });
  });

  it("mentions Boost only where Boost changes something", () => {
    expect(decodingConflict(make({ mpvHwdec: "on" }), true).note).toBeTruthy();
    expect(decodingConflict(make({ mpvHwdec: "auto" }), true)).toEqual({});
    expect(motionConflict(make(), true).note).toBeTruthy();
    expect(svpNote(make(svp), true)).toBeTruthy();
    expect(svpNote(make(svp), false)).toBeUndefined();
  });

  it("has Arabic for every text", () => {
    const on = make({ preferEmbeddedSubs: true, forcedSubsWhenNativeAudio: true, subtitlePreselect: true });
    const texts = [
      decodingConflict(make(svp), false).lock,
      decodingConflict(make({ ...svp, svpScope: "anime" }), false).note,
      decodingConflict(make({ mpvHwdec: "on" }), true).note,
      motionConflict(make(svp), true).lock,
      motionConflict(make(), true).note,
      rtxConflict(make(svp)).lock,
      rtxConflict(make({ mpvHwdec: "off" })).note,
      svpNote(make(svp), true),
      ...Object.values(subtitleNotes(on)),
      subtitleNotes(make({ preferEmbeddedSubs: true })).embedded,
    ];
    for (const text of texts) expect(ar[text ?? ""], text).toBeTruthy();
  });
});
