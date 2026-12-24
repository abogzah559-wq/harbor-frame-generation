import { beforeEach, expect, it, vi } from "vitest";
import { emptySnapshot, type PlayerSnapshot } from "@/lib/player/bridge";
import { setPlaybackClock } from "@/lib/player/playback-clock";
import type { LibraryItem } from "@/lib/stremio";
import { renderHook } from "@/lib/testing/render-hook";
import type { PlayerSrc } from "@/lib/view";

const net = vi.hoisted(() => ({ item: null as object | null, down: false, put: [] as Array<Record<string, unknown>> }));
vi.mock("@/lib/safe-fetch", () => ({
  safeFetch: async (url: string, init: { body: string }) => {
    if (net.down) throw new Error("network");
    if (url.endsWith("/datastoreGet")) return new Response(JSON.stringify({ result: net.item ? [net.item] : [] }));
    net.put.push(...JSON.parse(init.body).changes);
    return new Response(JSON.stringify({ result: { success: true } }));
  },
}));
vi.mock("@/lib/profiles", () => ({ useProfiles: () => ({ activeProfile: null }) }));
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const { useStremioSync, flushCloudSync } = await import("./use-stremio-sync");

const DAY_ONE = "2026-01-01T00:00:00.000Z";
const saved = { _id: "tt1", type: "movie", name: "Film", removed: false, temp: false, _ctime: DAY_ONE, _mtime: DAY_ONE, state: { timeOffset: 1000, duration: 5_000_000, watched: "marks" } } as LibraryItem;
const src = { url: "a", title: "Film", meta: { id: "tt1", type: "movie", name: "Film" } } as unknown as PlayerSrc;
const snap = (status: string, durationSec = 5000) => ({ ...emptySnapshot, status, durationSec }) as PlayerSnapshot;

/** Opens the film and plays it for ten minutes. */
async function play() {
  const props = (s: PlayerSnapshot) => ({ src, snap: s, authKey: "key", resolvedImdbId: "tt1", resolvedImdbVerified: true, resolutionSettled: true });
  const h = await renderHook(useStremioSync, props(snap("loading", 0)));
  setPlaybackClock(600, 600);
  await h.rerender(props(snap("playing")));
  return { ...h, pause: () => h.rerender(props(snap("paused"))) };
}

beforeEach(() => {
  Object.assign(net, { item: null, down: false, put: [] });
  setPlaybackClock(0, 0);
});

it("a saved film stays saved, with its marks", async () => {
  net.item = saved;
  const h = await play();
  await h.pause();
  expect(net.put.at(-1)).toMatchObject({ removed: false, temp: false, state: { timeOffset: 600_000, watched: "marks" } });
  await h.unmount();
});

it("a film that is not in the library goes in as played, not as saved", async () => {
  const h = await play();
  await h.pause();
  expect(net.put.at(-1)).toMatchObject({ removed: true, temp: true });
  await h.unmount();
});

it("nothing is written while the library cannot be read, and the place is not lost once it can", async () => {
  net.item = saved;
  net.down = true;
  const h = await play();
  await h.pause();
  await flushCloudSync();
  expect(net.put).toEqual([]);
  net.down = false;
  await flushCloudSync();
  expect(net.put).toHaveLength(1);
  expect(net.put[0]).toMatchObject({ removed: false, temp: false, state: { timeOffset: 600_000, watched: "marks" } });
  await h.unmount();
});
