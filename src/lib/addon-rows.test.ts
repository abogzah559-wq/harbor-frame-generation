import { beforeEach, expect, it, vi } from "vitest";
import type { AddonRow } from "./addons";

const disk = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) });
vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));

const addon = (id: string) => ({ id, transportUrl: `https://${id}.test/manifest.json`, manifest: { id, name: id, version: "1", types: ["movie"], resources: ["catalog"], catalogs: [{ type: "movie", id: "top", name: `Top of ${id}` }] } });
const film = (name: string) => ({ ok: true, json: async () => ({ metas: [{ id: "tt1", type: "movie", name }] }) });
const later = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

beforeEach(() => disk.set("harbor.installed-addons", JSON.stringify([addon("slow"), addon("quick"), addon("broken")])));

it("a slow addon holds back only its own row, and one that fails is named", async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.includes("slow.test")) await later(400);
    if (url.includes("broken.test")) throw new Error("offline");
    return film(url);
  });
  const { loadAddonRows } = await import("./addons");
  const seen: string[][] = [];
  const lost: string[] = [];
  const names = (rows: AddonRow[]) => rows.map((r) => r.name);
  const all = await loadAddonRows(null, { onPartial: (r) => seen.push(names(r)), onLost: (k) => lost.push(k) });
  expect(seen).toEqual([["Top of quick"]]);
  expect(names(all)).toEqual(["Top of slow", "Top of quick"]);
  expect(lost).toEqual(["broken-movie-top"]);
});

it("the saved rows are kept when an addon without a stored manifest cannot be reached", async () => {
  const { manifest: _, ...bare } = addon("bare");
  disk.set("harbor.installed-addons", JSON.stringify([bare]));
  vi.stubGlobal("fetch", async () => Promise.reject(new Error("offline")));
  const { loadAddonRows } = await import("./addons");
  const lost: string[] = [];
  expect(await loadAddonRows(null, { onLost: (k) => lost.push(k) })).toEqual([]);
  expect(lost).toEqual(["https://bare.test"]);
});

it("the saved rows are only kept when the account could not be reached", async () => {
  const { loadAddonRows } = await import("./addons");
  const ask = async (answer: () => Promise<object>) => {
    vi.stubGlobal("fetch", async (url: string) => (url.includes("addonCollectionGet") ? answer() : film(url)));
    const lost: string[] = [];
    await loadAddonRows("key", { onLost: (k) => lost.push(k) });
    return lost;
  };
  expect(await ask(async () => Promise.reject(new Error("offline")))).toEqual(["*"]);
  expect(await ask(async () => ({ ok: false, status: 503 }))).toEqual(["*"]);
  expect(await ask(async () => ({ ok: false, status: 403 }))).toEqual(["*"]);
  expect(await ask(async () => ({ ok: true, status: 200, json: async () => ({ error: { message: "Session does not exist" } }) }))).toEqual([]);
  expect(await ask(async () => ({ ok: true, status: 200, json: async () => ({ result: { addons: [] } }) }))).toEqual([]);
});
