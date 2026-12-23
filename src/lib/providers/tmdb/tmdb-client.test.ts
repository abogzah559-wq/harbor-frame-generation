import { expect, it, vi } from "vitest";

vi.mock("@tauri-apps/plugin-http", () => ({ fetch: async () => Promise.reject(new Error("not here")) }));
vi.stubGlobal("localStorage", { getItem: () => null });

it("a key TMDB refuses is no answer about the title, a missing title is one", async () => {
  const { ask, get } = await import("./tmdb-client");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const answer = (status: number) => vi.stubGlobal("fetch", async () => new Response("{}", { status }));
  for (const status of [401, 403]) {
    answer(status);
    expect(await ask("key", "movie/7")).toBeUndefined();
    expect(await get("key", "movie/7")).toBeNull();
  }
  answer(404);
  expect(await ask("key", "movie/7")).toBeNull();
});
