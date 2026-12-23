import { beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@/lib/testing/render-hook";

const calls: string[] = [];
let answer = "";
vi.mock("@/lib/providers/tmdb/tmdb-client", () => ({
  get: async (_key: string, path: string) => (calls.push(path), { title: answer }),
}));
vi.mock("@/lib/providers/anime-mapping", () => ({ externalToKitsu: async () => null, kitsuToImdb: async () => null }));
vi.mock("@/lib/safe-fetch", () => ({ safeFetch: async () => ({ ok: false }) }));

const disk = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => disk.get(k) ?? null,
  setItem: (k: string, v: string) => void disk.set(k, v),
});
vi.stubGlobal("requestIdleCallback", (run: () => void) => run());

const DAY = 24 * 3600 * 1000;
const film = { id: "tmdb:7", type: "movie" as const, name: "The Film" };
const saved = (age: number) => disk.set("harbor.ar-meta.v1", JSON.stringify({ "movie:tmdb:7": { n: "الفيلم", at: Date.now() - age } }));
const quiet = () => new Promise((ok) => setTimeout(ok, 20));

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  disk.clear();
  answer = "الفيلم الجديد";
});

async function show() {
  const m = await import("./arabic-meta");
  m.setArabicMetaKey("key");
  const first = m.arabicMetaNow(film).name;
  const hook = await renderHook((p: { meta: typeof film }) => m.useArabicMeta(p.meta), { meta: film });
  await quiet();
  return { first, later: hook.result.current.name };
}

it("a name kept a week ago is shown and not looked up", async () => {
  saved(7 * DAY);
  expect(await show()).toEqual({ first: "الفيلم", later: "الفيلم" });
  expect(calls).toEqual([]);
});

it("an old name is shown at once and looked up again behind it", async () => {
  saved(40 * DAY);
  expect(await show()).toEqual({ first: "الفيلم", later: "الفيلم الجديد" });
  expect(calls).toEqual(["movie/7"]);
});

it("an old name stays when nothing better is found", async () => {
  saved(40 * DAY);
  answer = "The Film";
  expect(await show()).toEqual({ first: "الفيلم", later: "الفيلم" });
});
