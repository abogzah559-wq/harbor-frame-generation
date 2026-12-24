import { describe, expect, it } from "vitest";
import { DEFAULT_BOOST_CONFIG, readConfig } from "./config";
import { explainFailure } from "./failure";
import boost from "@/lib/i18n/locales/ar/boost";

describe("readConfig", () => {
  it("survives nothing, garbage and strangers", () => {
    for (const raw of [null, "", "{", "null", "5"]) expect(readConfig(raw)).toEqual(DEFAULT_BOOST_CONFIG);
  });
  it("keeps the user's choices and lets the threads be measured", () => {
    const c = readConfig(JSON.stringify({ v: 2, remember: false, profile: { model: "4.26", maxGpu: 90, gpuThreads: 3, lookahead: 2 } }));
    expect(c.remember).toBe(false);
    expect(c.profile).toMatchObject({ model: "4.26", maxGpu: 90, gpuThreads: 0, lookahead: 2, sync: "auto" });
    expect(readConfig(JSON.stringify({ v: 2, profile: { gpuThreads: 4 } })).profile.gpuThreads).toBe(4);
    expect(readConfig(JSON.stringify({ v: 3, profile: { gpuThreads: 3 } })).profile.gpuThreads).toBe(3);
  });
  it("reads the first version's modes", () => {
    expect(readConfig(JSON.stringify({ profile: { fgMode: "adaptive", target: 60 } })).profile.fgMode).toBe("target");
    expect(readConfig(JSON.stringify({ profile: { fgMode: "adaptive", target: 0, procRes: "1440" } })).profile).toMatchObject({ fgMode: "auto", procRes: "auto" });
  });
});

describe("the size of new frames", () => {
  const load = (v: number | undefined, profile: Record<string, unknown>) => readConfig(JSON.stringify({ v, profile })).profile;
  it("goes back to the video's own once, whatever an older version had saved", () => {
    for (const v of [undefined, 1, 2, 3])
      for (const procRes of ["auto", "1080", "720"])
        expect(load(v, { procRes, model: "4.26", maxGpu: 70 }), `v${v} ${procRes}`).toMatchObject({ procRes: "auto", allowSmaller: false, model: "4.26", maxGpu: 70 });
  });
  it("stays what the user chooses after that", () => {
    const first = readConfig(JSON.stringify({ v: 3, profile: { procRes: "720" } }));
    const chosen = { ...first, profile: { ...first.profile, procRes: "720" as const, allowSmaller: true } };
    let saved = JSON.stringify(chosen);
    for (let start = 0; start < 3; start++) {
      expect(readConfig(saved).profile).toMatchObject({ procRes: "720", allowSmaller: true });
      saved = JSON.stringify(readConfig(saved));
    }
  });
  it("is only smaller on a clear yes", () => {
    for (const allowSmaller of [undefined, null, "false", 1, "yes"]) expect(load(4, { allowSmaller }).allowSmaller).toBe(false);
    expect(load(3, { allowSmaller: true }).allowSmaller).toBe(false);
  });
});

describe("explainFailure", () => {
  it.each([
    ["vkAllocateMemory failed -2", /memory/],
    ["vkCreateDevice failed -3", /Vulkan/],
    ["calibrate.py: no answer from the graphics driver", /stopped answering/],
    ["vapoursynth.Error: Failed to load librife.dll. GetLastError() returned 126", /missing or blocked/],
    ["Resize error: no path between colorspaces (format)", /format/],
    ["?", /unexpected/],
  ])("%s", (detail, want) => {
    const key = explainFailure(detail);
    expect(key).toMatch(want);
    expect(boost[key], "Arabic text").toBeTruthy();
  });
});
