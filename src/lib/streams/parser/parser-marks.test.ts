import { describe, expect, it } from "vitest";
import { detectHdr } from "./parser-hdr";
import { parseAudio } from "./parser-audio";

const sound = (name: string) => {
  const { codec, channels } = parseAudio(name, {} as never);
  return `${codec} ${channels}`;
};

describe("the marks of a source", () => {
  it("knows HDR10+ from HDR10", () => {
    expect(detectHdr("Film.2160p.HDR10+.HEVC")).toBe("HDR10+");
    expect(detectHdr("Film 2160p HDR10+")).toBe("HDR10+");
    expect(detectHdr("Film.2160p.HDR10Plus.HEVC")).toBe("HDR10+");
    expect(detectHdr("Film.2160p.HDR10P.HEVC")).toBe("HDR10+");
    expect(detectHdr("Film.2160p.HDR10.HEVC")).toBe("HDR10");
    expect(detectHdr("Film.2160p.HDR.HEVC")).toBe("HDR10");
    expect(detectHdr("Film.2160p.DV.HDR10+.HEVC")).toBe("DV+HDR10");
  });

  it("reads the sound and its channels where they are written together", () => {
    expect(sound("Film.1080p.WEB-DL.DDP5.1.H.264")).toBe("DD+ 6");
    expect(sound("Film.1080p.WEB-DL.DDP5.1.Atmos.H.264")).toBe("Atmos 6");
    expect(sound("Film 1080p DD+ 7.1")).toBe("DD+ 8");
    expect(sound("Film.1080p.EAC3.5.1")).toBe("DD+ 6");
    expect(sound("Film.1080p.BluRay.DD5.1.x264")).toBe("AC3 6");
    expect(sound("Film.1080p.WEBRip.AAC2.0.x264")).toBe("AAC 2");
    expect(sound("Film.1080p.WEBRip.AAC5.1")).toBe("AAC 6");
    expect(sound("Film.1080p.AAC.12.05.1.x265")).toBe("AAC 2");
  });
});
