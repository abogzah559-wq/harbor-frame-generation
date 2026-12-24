import { describe, expect, it } from "vitest";
import { parseStream } from "./parser";
import { dropStopped } from "./pipeline";
import type { Stream } from "./types";

const row = (name: string, more: Partial<Stream>) =>
  parseStream({ name, title: "The.Film.2024.1080p.WEB-DL.x264-GRP", addonId: "a", addonName: "Addon", ...more } as Stream);
const url = "https://addon.test/1.mkv";
const kept = (rows: ReturnType<typeof row>[], stopped: Parameters<typeof dropStopped>[1]) => dropStopped(rows, stopped).map((r) => r.name);

describe("links of an ended subscription", () => {
  const rows = [
    row("[RD+] one", { url }),
    row("[RD download] two", { url }),
    row("[TB+] three", { url }),
    row("four", { url }),
    row("[RD+] five", { infoHash: "0".repeat(40) }),
  ];

  it("go, whether they were cached or not", () => {
    expect(kept(rows, ["rd"])).toEqual(["[TB+] three", "four", "[RD+] five"]);
  });

  it("stay while the subscription runs", () => {
    expect(kept(rows, [])).toHaveLength(5);
  });

  it("a torrent stays: another service or the engine can play it", () => {
    expect(kept(rows, ["rd", "tb", "ad", "pm", "dl"])).toEqual(["four", "[RD+] five"]);
  });
});
