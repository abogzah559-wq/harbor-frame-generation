import { beforeEach, expect, it, vi } from "vitest";

const sent: string[] = [];
/** AniList as it counts: 30 in a minute, and nothing for a while after more. */
let left = 30;
let refusedUntil = 0;
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
  const { name } = JSON.parse(String(init.body)).variables;
  if (Date.now() < refusedUntil || left === 0) {
    refusedUntil ||= Date.now() + 20_000;
    return new Response("", { status: 429, headers: { "x-ratelimit-reset": String(Math.ceil(refusedUntil / 1000)) } });
  }
  left--;
  sent.push(name);
  return new Response(JSON.stringify({ data: name }));
});

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  sent.length = 0;
  left = 30;
  refusedUntil = 0;
});
const client = async () => {
  const { anilistRequest } = await import("./client");
  return (name: string, when?: "later") => anilistRequest<string>("", { name }, undefined, true, when);
};

it("many lists and pictures do not go over the limit, and all come in the end", async () => {
  const ask = await client();
  const all = Promise.all(Array.from({ length: 34 }, (_, i) => ask(`list ${i}`, "later")));
  await vi.advanceTimersByTimeAsync(1000);
  expect(sent).toHaveLength(20);
  // What the user opens meanwhile does not wait for them.
  await ask("page");
  expect(sent.at(-1)).toBe("page");
  left = 30;
  await vi.advanceTimersByTimeAsync(61_000);
  expect(new Set(await all).size).toBe(34);
});

it("after a refusal all wait until AniList opens again, and nothing is lost", async () => {
  left = 2;
  const ask = await client();
  const all = Promise.all(["a", "b", "c", "d"].map((n) => ask(n)));
  await vi.advanceTimersByTimeAsync(15_000);
  expect(sent).toEqual(["a", "b"]);
  left = 30;
  await vi.advanceTimersByTimeAsync(10_000);
  expect(await all).toEqual(["a", "b", "c", "d"]);
});
