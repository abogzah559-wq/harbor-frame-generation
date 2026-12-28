import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/active-profile-id", () => ({ activeProfileId: () => "p1" }));
vi.mock("@/lib/when-idle", () => ({ whenIdle: (run: () => void) => run() }));

const disk = new Map<string, string>();
const load = async () => {
  vi.resetModules();
  return import("./kept-pages");
};
beforeEach(() => {
  vi.useFakeTimers();
  disk.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("is there after the next start", async () => {
  (await load()).keepPage("a", ["x"]);
  expect((await load()).keptPage("a")).toEqual(["x"]);
});

it("writes what was made ready together, a while later", async () => {
  const { keepPage } = await load();
  keepPage("a", 1, true);
  keepPage("b", 2, true);
  expect(disk.size).toBe(0);
  vi.advanceTimersByTime(30_000);
  const again = await load();
  expect([again.keptPage("a"), again.keptPage("b")]).toEqual([1, 2]);
});

it("never gives up a page somebody saw for one that was only made ready", async () => {
  const { keepPage, keptPage, roomAhead } = await load();
  for (let i = 0; i < 199; i++) keepPage(`seen ${i}`, i);
  expect(roomAhead()).toBe(true);
  keepPage("ready", 1, true);
  expect(roomAhead()).toBe(false);
  keepPage("seen last", 1);
  expect(keptPage("ready")).toBeNull();
  expect(keptPage("seen 0")).toBe(0);
  keepPage("another", 1);
  expect(keptPage("seen 0")).toBeNull();
});

it("keeps what somebody saw when the same page comes out of the preparations after that", async () => {
  const { keepPage, keptPage } = await load();
  keepPage("a", ["all", "of", "it"]);
  keepPage("a", ["some"], true);
  expect(keptPage("a")).toEqual(["all", "of", "it"]);
});
