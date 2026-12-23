import { describe, expect, it } from "vitest";
import { DEFAULT } from "./defaults";
import { changedSettingKeys } from "./diff";

describe("changedSettingKeys", () => {
  it("counts another audio device as one change", () => {
    const next = { ...DEFAULT, audioDevice: "wasapi/{a}", audioDeviceName: "Speakers" };
    expect(changedSettingKeys(next, DEFAULT)).toEqual(["audioDevice"]);
  });
});
