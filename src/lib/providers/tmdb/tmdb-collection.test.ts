import { expect, it, vi } from "vitest";

vi.mock("@tauri-apps/plugin-http", () => ({ fetch: async () => Promise.reject(new Error("not here")) }));
vi.stubGlobal("localStorage", { getItem: () => null });

it("a series is searched by its English name, and again when there was no answer", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { tmdbSearchCollectionId } = await import("./tmdb-collection");
  const asked: string[] = [];
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal("fetch", async (url: string | URL) => {
      asked.push(String(url));
      return new Response(JSON.stringify(body), { status });
    });
  answer(401, {});
  expect(await tmdbSearchCollectionId("key", "Top Gun")).toBeNull();
  answer(200, { results: [{ id: 531330, name: "Top Gun Collection" }] });
  expect(await tmdbSearchCollectionId("key", "Top Gun")).toBe(531330);
  expect(asked.every((u) => new URL(u).searchParams.get("language") === "en-US")).toBe(true);
});
