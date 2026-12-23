import { expect, it, vi } from "vitest";

vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
const { DEFAULT } = await import("@/lib/settings/defaults");
const { compileMpvOptions, mergeMpvOptions } = await import("./mpv-tuning");
const lines = (change: object) => compileMpvOptions({ ...DEFAULT, ...change }).split("\n").filter(Boolean);

it("adds nothing for the defaults", () => {
  expect(lines({})).toEqual([]);
  expect(mergeMpvOptions(DEFAULT, false)).toBeUndefined();
});

it("each picture setting has a line of its own", () => {
  expect(lines({ mpvQuality: "performance" })).toContain("scale=bilinear");
  expect(lines({ mpvQuality: "quality" })).toContain("scale=ewa_lanczossharp");
  expect(lines({ mpvHwdec: "on" })).toEqual(["hwdec=yes"]);
  expect(lines({ mpvHwdec: "off" })).toEqual(["hwdec=no"]);
  expect(lines({ mpvDownmixStereo: true })).toEqual(["audio-channels=stereo"]);
  expect(lines({ mpvTweaks: { contrast: "8", gamma: "" } })).toEqual(["contrast=8"]);
});

it("the big buffer asks for more than mpv gets anyway", () => {
  // what mpv.rs sets for everyone: 512 MiB, 300 seconds
  const value = (name: string) => parseInt(lines({ mpvBufferBoost: true }).find((l) => l.startsWith(`${name}=`))!.split("=")[1]);
  expect(value("demuxer-max-bytes")).toBeGreaterThan(512);
  expect(value("demuxer-readahead-secs")).toBeGreaterThan(300);
});

it("the display panel sets the contrast HDR is brought down to, when it is brought down", () => {
  expect(lines({ playerDisplayPanel: "oled" })).toEqual(["target-contrast=inf"]);
  expect(lines({ playerDisplayPanel: "lcd" })).toEqual(["target-contrast=1000"]);
  expect(lines({ playerDisplayPanel: "lcd", playerHdrToSdr: false })).toEqual([]);
});

it("SVP's decoder choice comes after hardware decoding, and the user's own lines after both", () => {
  const all = mergeMpvOptions({ ...DEFAULT, mpvHwdec: "on", svpVpyPath: "C:\\svp\\a.vpy", mpvExtraOptions: "hwdec=no" }, true)!.split("\n");
  expect(all.filter((l) => l.startsWith("hwdec="))).toEqual(["hwdec=yes", "hwdec=auto-copy", "hwdec=no"]);
  expect(all).toContain("vf=vapoursynth=[C:/svp/a.vpy]");
});
