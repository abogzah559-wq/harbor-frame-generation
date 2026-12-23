import { beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@/lib/testing/render-hook";

const calls: string[] = [];
let answer = "";
let online = true;
let translate = async () => ({ ok: false }) as { ok: boolean; json?: () => Promise<unknown> };
vi.mock("@/lib/providers/tmdb/tmdb-client", () => ({
  get: async (_key: string, path: string) => (calls.push(path), online ? { title: answer } : null),
}));
vi.mock("@/lib/providers/anime-mapping", () => ({ externalToKitsu: async () => null, kitsuToImdb: async () => null }));
vi.mock("@/lib/safe-fetch", () => ({ safeFetch: () => translate() }));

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
  online = true;
  translate = async () => ({ ok: false });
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

it("an old name nobody could look up is asked for again soon", async () => {
  saved(40 * DAY);
  online = false;
  expect(await show()).toEqual({ first: "الفيلم", later: "الفيلم" });
  vi.useFakeTimers({ now: Date.now() + 11 * 60_000, toFake: ["Date"] });
  const m = await import("./arabic-meta");
  await renderHook((p: { meta: typeof film }) => m.useArabicMeta(p.meta), { meta: film });
  await quiet();
  vi.useRealTimers();
  expect(calls).toEqual(["movie/7", "movie/7"]);
});

it("a page opened while its card is looked up still gets its story, and asks once", async () => {
  const page = { ...film, description: "A long story." };
  let asked = 0;
  translate = async () => (asked++, { ok: true, json: async () => [[["قصة طويلة."]]] });
  const m = await import("./arabic-meta");
  m.setArabicMetaKey("key");
  await renderHook((p: { meta: typeof page }) => m.useArabicMeta(p.meta), { meta: page });
  const open = await renderHook((p: { meta: typeof page }) => m.useArabicMeta(p.meta, true), { meta: page });
  await quiet();
  expect(open.result.current).toMatchObject({ name: "الفيلم الجديد", description: "قصة طويلة." });
  expect(asked).toBe(1);
});

it("a story nobody translates is not asked for over and over", async () => {
  let asked = 0;
  translate = async () => (asked++, { ok: false });
  const m = await import("./arabic-meta");
  m.setArabicMetaKey("key");
  await renderHook((p: { meta: typeof film }) => m.useArabicMeta(p.meta, true), { meta: { ...film, description: "A long story." } });
  await quiet();
  expect(asked).toBe(1);
});
