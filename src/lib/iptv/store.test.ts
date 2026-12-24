import { expect, it, vi } from "vitest";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null });
const loads: string[] = [];
vi.mock("./ingest/load", async () => {
  const { liveContainerPref } = await import("./settings-bridge");
  return { loadFromShape: async (src: { id: string }) => (loads.push(`${src.id} ${liveContainerPref()}`), { id: src.id, fetchedAt: Date.now(), channels: [] }) };
});
const { loadPlaylist } = await import("./store");

it("channels are asked for again when their format is changed, and only then", async () => {
  const tv = { id: "tv", name: "TV", url: "http://tv.test" };
  await loadPlaylist(tv);
  await loadPlaylist(tv);
  data.set("harbor.settings", JSON.stringify({ iptvLiveContainer: "m3u8" }));
  await loadPlaylist(tv);
  await loadPlaylist(tv);
  data.delete("harbor.settings");
  await loadPlaylist(tv);
  expect(loads).toEqual(["tv ts", "tv m3u8", "tv ts"]);
});
