import { expect, it, vi } from "vitest";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null });
const { epgProgramsForChannel } = await import("./epg-resolver");
const { liveContainerPref } = await import("./settings-bridge");

const HOUR = 3_600_000;
const channel = (attrs: Record<string, string> = {}) => ({ id: "c", tvgId: "news", name: "News", logo: null, group: null, url: "http://tv/1.ts", catchupSource: null, durationSec: null, attrs });
const epg = { byChannel: new Map([["news", [{ title: "Bulletin", startMs: 10 * HOUR, endMs: 11 * HOUR }]]]) } as unknown as Parameters<typeof epgProgramsForChannel>[1];
const startOf = (attrs?: Record<string, string>) => epgProgramsForChannel(channel(attrs), epg, new Map([["news", 1]]))![0].startMs / HOUR;

it("the guide moves by the chosen hours, on top of what the playlist says", () => {
  expect(startOf()).toBe(10);
  data.set("harbor.settings", JSON.stringify({ iptvEpgOffsetHours: -2.5 }));
  expect(startOf()).toBe(7.5);
  expect(startOf({ "tvg-shift": "1" })).toBe(8.5);
});

it("reads the settings once for a whole list of channels", () => {
  data.set("harbor.settings", JSON.stringify({ iptvEpgOffsetHours: 1, iptvLiveContainer: "m3u8" }));
  const parse = vi.spyOn(JSON, "parse");
  for (let i = 0; i < 500; i++) startOf();
  expect(liveContainerPref()).toBe("m3u8");
  expect(parse).toHaveBeenCalledTimes(1);
});
