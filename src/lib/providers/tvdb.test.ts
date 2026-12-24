import { beforeEach, expect, it, vi } from "vitest";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) });
const logins: unknown[] = [];
vi.mock("@/lib/safe-fetch", () => ({
  safeFetch: async (url: string, init: { body?: string }) => {
    if (url.endsWith("/login")) logins.push(JSON.parse(init.body!));
    return { ok: true, status: 200, json: async () => ({ data: url.endsWith("/login") ? { token: "t" } : [] }) };
  },
}));
const { tvdbSeriesByImdb } = await import("./tvdb");

beforeEach(() => void (logins.length = 0));

it("signs in with the PIN of the subscriber, and again when the PIN changes", async () => {
  await tvdbSeriesByImdb("key", "tt1");
  data.set("harbor.settings", JSON.stringify({ tvdbPin: " ABC123 " }));
  await tvdbSeriesByImdb("key", "tt2");
  await tvdbSeriesByImdb("key", "tt3");
  expect(logins).toEqual([{ apikey: "key" }, { apikey: "key", pin: "ABC123" }]);
});
