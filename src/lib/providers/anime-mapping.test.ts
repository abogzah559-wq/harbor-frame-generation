import { expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
const answer = async () => new Response(JSON.stringify({ anidb: 1539, anilist: 19, myanimelist: 19, kitsu: 10 }));
vi.stubGlobal("fetch", answer);
vi.mock("@/lib/safe-fetch", () => ({ safeFetch: answer }));
vi.mock("@/lib/providers/anizip", async (real) => ({ ...(await real<object>()), aniZipByKitsu: async () => null }));
const { kitsuToAnilist, kitsuToMal } = await import("./anime-mapping");

it("the numbers of an anime on the other sites come from one answer", async () => {
  expect(await kitsuToMal(10)).toBe(19);
  expect(await kitsuToAnilist(10)).toBe(19);
});
