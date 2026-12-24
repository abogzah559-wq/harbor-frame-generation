import { afterEach, expect, it, vi } from "vitest";
import type { Settings } from "@/lib/settings";

const LINKS = { anilist: 1, kitsu: 10, myanimelist: 100 };
const anime = (id: string, title: string) => ({ id, type: "anime", attributes: { canonicalTitle: title, titles: { en: title }, subtype: "TV", episodeCount: 1, startDate: "2010-01-01", genres: [] }, relationships: { genres: { data: [{ type: "genres", id: "1" }] } } });
const reply = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const never = () => new Promise<Response>(() => {});

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal("window", globalThis);
afterEach(() => vi.useRealTimers());

it("the page of an anime does not wait for AniList's cast, nor for similar titles", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = decodeURIComponent(String(input));
    if (url.includes("anilist.co")) return reply({}, 429, { "retry-after": "30" });
    if (url.includes("relations.yuna.moe")) return reply(url.includes("/v2/") ? [LINKS] : LINKS);
    if (url.includes("filter[genres]")) return never();
    if (url.includes("/anime/10?")) return reply({ data: anime("10", "Sky Harbor"), included: [{ id: "1", type: "genres", attributes: { name: "Action", slug: "action" } }] });
    if (url.includes("kitsu.io")) return reply({ data: [] });
    return reply({}, 404);
  });
  const { animeDetails } = await import("./anime-detail");
  const asked = animeDetails({ tmdbKey: "", fanartKey: "" } as Settings, { id: "kitsu:10", type: "series", name: "Sky Harbor" });
  await vi.advanceTimersByTimeAsync(2500);
  const page = (await asked)!;
  expect(page.detail).toMatchObject({ title: "Sky Harbor", cast: [], similar: [] });
  const [extras] = page.later;
  expect(await extras).toMatchObject({ gallery: { logos: [] } });
  // The seasons have their own patience with AniList.
  await vi.advanceTimersByTimeAsync(9500);
  expect((await page.franchisePromise).map((f) => f.meta.id)).toEqual(["kitsu:10"]);
});
