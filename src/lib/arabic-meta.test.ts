import { beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@/lib/testing/render-hook";

const calls: string[] = [];
let answer = "";
let online = true;
let translate: (url: string) => Promise<{ ok: boolean; json?: () => Promise<unknown> }>;
let overviews: Record<string, string> = {};
vi.mock("@/lib/providers/tmdb/tmdb-client", () => ({
  ask: async (_key: string, path: string, p: { language: string }) => (
    calls.push(path), online ? { title: answer, overview: overviews[p.language] } : undefined
  ),
}));
vi.mock("@/lib/providers/anime-mapping", () => ({ externalToKitsu: async () => null, kitsuToImdb: async () => null }));
vi.mock("@/lib/providers/anime-kitsu-addon", () => ({ animeKitsuMeta: async () => null }));
vi.mock("@/lib/safe-fetch", () => ({ safeFetch: (url: string) => translate(url) }));

const disk = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => disk.get(k) ?? null,
  setItem: (k: string, v: string) => void disk.set(k, v),
});
vi.stubGlobal("requestIdleCallback", (run: () => void) => run());

const DAY = 24 * 3600 * 1000;
const film = { id: "tmdb:7", type: "movie" as const, name: "The Film" };
const saved = (age: number) => disk.set("harbor.ar-meta.v1", JSON.stringify({ "movie:tmdb:7": { n: "الفيلم", at: Date.now() - age } }));
const quiet = (ms = 20) => new Promise((ok) => setTimeout(ok, ms));

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  disk.clear();
  answer = "الفيلم الجديد";
  online = true;
  overviews = {};
  translate = async () => ({ ok: false });
});

async function show() {
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "key", gemini: "" });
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
  m.setArabicMetaKeys({ tmdb: "key", gemini: "" });
  await renderHook((p: { meta: typeof page }) => m.useArabicMeta(p.meta), { meta: page });
  const open = await renderHook((p: { meta: typeof page }) => m.useArabicMeta(p.meta, true), { meta: page });
  await quiet();
  expect(open.result.current).toMatchObject({ name: "الفيلم الجديد", description: "قصة طويلة." });
  expect(asked).toBe(1);
});

it("a name nobody could look up is asked for again soon, even when its story was found", async () => {
  online = false;
  let names = true;
  translate = async () => (names ? { ok: false } : { ok: true, json: async () => [[["قصة طويلة."]]] });
  const page = { ...film, description: "A long story." };
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "key", gemini: "" });
  const open = async () => (await renderHook((p: { meta: typeof page }) => m.useArabicMeta(p.meta, true), { meta: page }), quiet(200)); // names wait for each other
  await renderHook((p: { meta: typeof page }) => m.useArabicMeta(p.meta), { meta: page });
  await quiet(200);
  names = false;
  await open();
  online = true;
  vi.useFakeTimers({ now: Date.now() + 11 * 60_000, toFake: ["Date"] });
  await open();
  vi.useRealTimers();
  expect(calls).toEqual(["movie/7", "movie/7"]);
});

it("a story nobody translates is not asked for over and over", async () => {
  let asked = 0;
  translate = async () => (asked++, { ok: false });
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "key", gemini: "" });
  await renderHook((p: { meta: typeof film }) => m.useArabicMeta(p.meta, true), { meta: { ...film, description: "A long story." } });
  await quiet();
  expect(asked).toBe(1);
});

it("a title that came without a story gets the one TMDB has, in Arabic", async () => {
  overviews = { "ar-SA": "", "en-US": "A story <b>in English</b>." };
  const asked: string[] = [];
  translate = async (url: string) => (asked.push(decodeURIComponent(url)), { ok: true, json: async () => [[["قصة بالعربي."]]] });
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "key", gemini: "" });
  const story = () => m.arabicStory({ id: "tmdb:movie:7", type: "movie", name: "الفيلم" });
  expect(await story()).toBe("قصة بالعربي.");
  expect(asked[0]).toContain("q=A story in English.");
  await story();
  expect(asked).toHaveLength(1);
});

it("a story is shown once it is Arabic, and as it came only when nobody could be reached", async () => {
  online = false;
  let release = () => {};
  translate = () => new Promise((ok) => (release = () => ok({ ok: false })));
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "", gemini: "" });
  const page = { ...film, name: "الفيلم", description: "A long story." };
  const hook = await renderHook((p: { meta: typeof page }) => m.useArabicStory(p.meta), { meta: page });
  await quiet();
  expect(hook.result.current).toEqual({ story: undefined, pending: true });
  release();
  await quiet();
  release();
  await quiet();
  expect(hook.result.current).toEqual({ story: "A long story.", pending: false });
});

it("a banner takes the titles that have their story in Arabic", async () => {
  translate = async (url: string) => (await quiet(30), url.includes("lost") ? { ok: false } : { ok: true, json: async () => [[["قصة."]]] });
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "", gemini: "" });
  const of = (id: string, description: string) => ({ id, type: "movie" as const, name: "فيلم", description });
  const metas = [of("tt1", "قصة جاهزة"), of("tt2", "lost"), of("tt3", "found"), of("tt4", "found")];
  const hook = await renderHook((p: { metas: typeof metas }) => m.useToldInArabic(p.metas), { metas });
  expect(hook.result.current).toMatchObject({ told: [{ id: "tt1" }], waiting: true });
  await quiet(120);
  expect(hook.result.current.told.map((x) => x.id)).toEqual(["tt1", "tt3", "tt4"]);
  expect(hook.result.current.waiting).toBe(false);
});

it("a title that came without its story is told in Arabic once the story comes", async () => {
  answer = "";
  translate = async (url) => ({ ok: true, json: async () => [[[/story/i.test(decodeURIComponent(url)) ? "قصة طويلة." : "فيلم"]]] });
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "", gemini: "" });
  const bare = { id: "tt1", type: "movie" as const, name: "The Film", description: undefined as string | undefined };
  const page = await renderHook((p: { meta: typeof bare }) => m.useArabicMeta(p.meta, true), { meta: bare });
  await quiet(200);
  expect(page.result.current.name).toBe("فيلم");
  await page.rerender({ meta: { ...bare, description: "A long story." } });
  await quiet(200);
  expect(page.result.current.description).toBe("قصة طويلة.");
});

it("a story that was marked as missing before is looked for when there is one", async () => {
  disk.set("harbor.ar-meta.v1", JSON.stringify({ "movie:tt1": { n: "فيلم", s: true, at: Date.now() } }));
  translate = async () => ({ ok: true, json: async () => [[["قصة طويلة."]]] });
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "", gemini: "" });
  expect(await m.arabicStory({ id: "tt1", type: "movie", name: "The Film", description: "A long story." })).toBe("قصة طويلة.");
});

const MONSTER = { id: "tmdb:tv:30981", type: "series" as const, name: "وحش" };
it("the name of an anime is the one it is known by, not a translation", async () => {
  const m = await import("./arabic-meta");
  expect(m.arabicMetaNow(MONSTER)).toEqual({ ...MONSTER, name: "مونستر" });
  expect(m.arabicMetaNow({ ...MONSTER, id: "kitsu:10", name: "Monster" })).toMatchObject({ name: "مونستر", releaseTitle: "Monster" });
});

it("a translated name an older version kept for an anime is written anew, without the translator", async () => {
  const anime = { id: "kitsu:999999", type: "series" as const, name: "The Dark Flower", romaji: "Kuroi Hana" };
  disk.set("harbor.ar-meta.v1", JSON.stringify({ "series:kitsu:999999": { n: "الزهرة المظلمة", at: Date.now() } }));
  const asked: string[] = [];
  translate = async (url) => (asked.push(url), { ok: false });
  const m = await import("./arabic-meta");
  expect(m.arabicMetaNow(anime).name).toBe("The Dark Flower");
  const hook = await renderHook((p: { meta: typeof anime }) => m.useArabicMeta(p.meta), { meta: anime });
  await quiet();
  expect(hook.result.current.name).toBe("كوروي هانا");
  expect(asked).toEqual([]);
});

it("a rare anime with an id of another site is found by its Japanese name", async () => {
  const film = { id: "tt9999999", type: "series" as const, name: "The Dark Flower", genres: ["Animation", "Drama"] };
  vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({ titles: { "x-jat": "Kuroi Hana" } }) }));
  translate = async () => ({ ok: true, json: async () => [[["الزهرة المظلمة", ""]]] });
  const m = await import("./arabic-meta");
  const hook = await renderHook((p: { meta: typeof film }) => m.useArabicMeta(p.meta), { meta: film });
  await quiet();
  expect(hook.result.current.name).toBe("كوروي هانا");
});

it("a story that came back untranslated says nothing about a longer one", async () => {
  translate = async (url) => ({ ok: true, json: async () => [[[/long/i.test(decodeURIComponent(url)) ? "قصة طويلة." : "TBA"]]] });
  const m = await import("./arabic-meta");
  m.setArabicMetaKeys({ tmdb: "", gemini: "" });
  const title = { id: "tt1", type: "movie" as const, name: "فيلم" };
  expect(await m.arabicStory({ ...title, description: "TBA" })).toBeNull();
  expect(await m.arabicStory({ ...title, description: "A long story." })).toBe("قصة طويلة.");
});
