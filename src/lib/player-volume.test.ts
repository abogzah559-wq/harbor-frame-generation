import { beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "harbor.player.volume.v1";
const disk = new Map<string, string>();

/** A new run of the program: the module starts over, the disk stays. */
async function start() {
  vi.resetModules();
  return import("./player-volume");
}

beforeEach(() => {
  disk.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
  });
});

describe("player volume", () => {
  it("starts at full volume and remembers a change", async () => {
    expect((await start()).readPlayerVolume()).toEqual({ volume: 1, muted: false });
    (await start()).writePlayerVolume({ volume: 0.4, muted: false });
    expect((await start()).readPlayerVolume()).toEqual({ volume: 0.4, muted: false });
  });

  it("keeps mute between episodes but not between runs", async () => {
    const run = await start();
    run.readPlayerVolume();
    run.writePlayerVolume({ volume: 0.6 });
    run.writePlayerVolume({ muted: true });
    expect(run.readPlayerVolume()).toEqual({ volume: 0.6, muted: true });
    expect((await start()).readPlayerVolume()).toEqual({ volume: 0.6, muted: false });
  });

  it("does not start silent after the volume was turned down to nothing", async () => {
    const run = await start();
    run.readPlayerVolume();
    run.writePlayerVolume({ volume: 0.7, muted: false });
    run.writePlayerVolume({ volume: 0, muted: false });
    expect(run.readPlayerVolume()).toEqual({ volume: 0, muted: false });
    expect((await start()).readPlayerVolume()).toEqual({ volume: 0.7, muted: false });
  });

  it("recovers what an older version saved as silent", async () => {
    disk.set(KEY, JSON.stringify({ volume: 0, muted: true }));
    const run = await start();
    expect(run.readPlayerVolume()).toEqual({ volume: 1, muted: false });
    expect(run.readPlayerVolume()).toEqual({ volume: 1, muted: false });
  });

  it("keeps boosted and very low volumes that can still be heard", async () => {
    for (const volume of [6, 2.5, 0.05]) {
      disk.set(KEY, JSON.stringify({ volume, muted: false }));
      expect((await start()).readPlayerVolume().volume).toBe(volume);
    }
  });

  it("survives damaged data", async () => {
    for (const raw of ["null", "{", '{"volume":"loud"}', '{"volume":99}', "7"]) {
      disk.set(KEY, raw);
      expect((await start()).readPlayerVolume()).toEqual({ volume: 1, muted: false });
    }
  });
});
