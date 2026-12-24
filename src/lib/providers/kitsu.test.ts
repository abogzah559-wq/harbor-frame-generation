import { afterEach, describe, expect, it, vi } from "vitest";
import { kitsuEpisodes, kitsuOfAnilist } from "./kitsu";

afterEach(() => vi.unstubAllGlobals());

/** Kitsu itself: no more than 20 at a time, and an error for who asks for more. */
function stubKitsu(count: number) {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: string) => {
    const url = new URL(input);
    asked.push(url.search);
    const limit = Number(url.searchParams.get("page[limit]"));
    const offset = Number(url.searchParams.get("page[offset]") ?? 0);
    if (limit > 20) return new Response(JSON.stringify({ errors: [{ title: "Limit exceeds maximum page size of 20." }] }), { status: 400 });
    const data = Array.from({ length: Math.min(limit, count - offset) }, (_, i) => ({ id: String(offset + i + 1), type: "episodes", attributes: { number: offset + i + 1 } }));
    return new Response(JSON.stringify({ data, meta: { count } }));
  });
  return asked;
}

describe("the lists of Kitsu", () => {
  it("are read page by page", async () => {
    const asked = stubKitsu(47);
    expect((await kitsuEpisodes(1, 100)).map((e) => e.number)).toEqual(Array.from({ length: 47 }, (_, i) => i + 1));
    expect(asked).toHaveLength(3);
  });

  it("end where the caller wants no more", async () => {
    stubKitsu(1000);
    expect(await kitsuEpisodes(2, 30)).toHaveLength(30);
  });

  it("say which entry is that of AniList", async () => {
    vi.stubGlobal("fetch", async () =>
      new Response(JSON.stringify({ data: [{ id: "1", type: "mappings", attributes: { externalId: "162314" }, relationships: { item: { data: { type: "anime", id: "47132" } } } }] })),
    );
    expect(await Promise.all([kitsuOfAnilist(162314), kitsuOfAnilist(5)])).toEqual([47132, undefined]);
  });
});
