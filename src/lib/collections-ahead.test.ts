import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { SourceFolder, SourceRow } from "@/lib/custom-sources";

const now = vi.hoisted(() => ({ playing: false, slow: false, metered: false, filled: 0, kept: new Map<string, unknown>(), saved: [] as string[], asked: [] as string[] }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: async (what: string) => what === "line_is_metered" && now.metered }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({}) }));
vi.mock("@/lib/settings", () => ({ useSettings: () => ({}) }));
vi.mock("@/lib/when-idle", () => ({ whenIdle: (run: () => void) => run() }));
vi.mock("@/lib/image-cache/download", () => ({ afterPictures: (run: () => void) => run() }));
vi.mock("@/lib/image-cache/line-speed", () => ({ slowLine: () => now.slow }));
vi.mock("@/lib/image-cache", () => ({
  isPlaying: () => now.playing,
  onDisk: (url: string) => now.saved.includes(url),
  picturesFilled: () => now.filled,
  savePicture: async (url: string) => void now.saved.push(url),
  storeReady: Promise.resolve(),
}));
vi.mock("@/lib/kept-pages", () => ({
  briefly: (metas: unknown[], most: number) => metas.slice(0, most),
  keepPage: (id: string, metas: unknown) => void now.kept.set(id, metas),
  keptPage: (id: string) => now.kept.get(id) ?? null,
  roomAhead: () => now.kept.size < 100,
}));
vi.mock("@/lib/nuvio/folder-grid", () => ({
  buildFolderGrid: async (folder: { id: string }) => ({
    id: folder.id,
    fetcher: async () => {
      now.asked.push(folder.id);
      return Array.from({ length: 20 }, (_, i) => ({ id: `${folder.id}-${i}`, poster: `https://p.test/${folder.id}/${i}.jpg` }));
    },
  }),
}));

import { leaveCollection, pointAtCollection, prepareAll } from "./collections-ahead";

const rows = [0, 1].map((r) => ({ id: `r${r}`, title: "", folders: Array.from({ length: 10 }, (_, i) => ({ id: `f${r}.${i}`, coverImageUrl: `https://c.test/${r}/${i}.jpg` }) as unknown as SourceFolder) }) as unknown as SourceRow);
const run = async (ms = 60_000, gone = () => false) => {
  void prepareAll(rows, {} as Parameters<typeof prepareAll>[1], gone);
  await vi.advanceTimersByTimeAsync(ms);
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", { hidden: false });
  Object.assign(now, { playing: false, slow: false, metered: false, filled: 0, saved: [], asked: [] });
  now.kept.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("leaves the first seconds to the front page", async () => {
  await run(14_000);
  expect(now.asked).toEqual([]);
});
it("makes the tiles ready that a row shows, with their first posters and cover", async () => {
  await run();
  expect(now.asked).toHaveLength(16);
  expect(now.kept.get("f0.0")).toHaveLength(14);
  expect(now.saved.filter((u) => u.includes("p.test/f0.0/"))).toHaveLength(8);
  expect(now.saved.filter((u) => u.includes("c.test"))).toHaveLength(16);
});
it("does not ask again for what is here", async () => {
  await run();
  now.asked.length = 0;
  const saved = now.saved.length;
  await run();
  expect(now.asked).toEqual([]);
  expect(now.saved).toHaveLength(saved);
});
it("takes no pictures on a slow line, nor when they would push out others", async () => {
  now.slow = true;
  await run();
  expect(now.asked).toHaveLength(16);
  expect(now.saved).toEqual([]);
  now.kept.clear();
  Object.assign(now, { slow: false, filled: 0.6 });
  await run();
  expect(now.saved).toEqual([]);
});
it("waits while something plays", async () => {
  now.playing = true;
  await run(120_000);
  expect(now.asked).toEqual([]);
  now.playing = false;
  await vi.advanceTimersByTimeAsync(30_000);
  expect(now.asked).toHaveLength(16);
});
it("stops when it is not wanted any more", async () => {
  let gone = false;
  await run(17_000, () => gone);
  const asked = now.asked.length;
  expect(asked).toBeGreaterThan(0);
  expect(asked).toBeLessThan(16);
  gone = true;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(now.asked).toHaveLength(asked);
});

it("asks for nothing ahead on a line that is paid for by the megabyte", async () => {
  now.metered = true;
  await run();
  expect(now.asked).toEqual([]);
  expect(now.saved).toEqual([]);
});
it("makes a tile ready that the mouse rests on, not those that it passes", async () => {
  const [a, b, c] = rows[0].folders;
  const keys = {} as Parameters<typeof prepareAll>[1];
  pointAtCollection(a, keys);
  await vi.advanceTimersByTimeAsync(40);
  pointAtCollection(b, keys);
  await vi.advanceTimersByTimeAsync(40);
  leaveCollection();
  await vi.advanceTimersByTimeAsync(500);
  expect(now.asked).toEqual([]);
  pointAtCollection(c, keys);
  await vi.advanceTimersByTimeAsync(200);
  expect(now.asked).toEqual([c.id]);
});
