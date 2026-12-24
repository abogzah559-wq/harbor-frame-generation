import { beforeEach, expect, it, vi } from "vitest";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null });
vi.stubGlobal("window", { __TAURI_INTERNALS__: {}, setTimeout, clearTimeout, location: { port: "", hostname: "" } });
const own = vi.hoisted(() => ({ running: false }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => own }));
const asked: string[] = [];
let answers = true;
vi.stubGlobal("fetch", async (url: string) => {
  asked.push(url);
  if (!answers) throw new Error("no server");
  return { ok: true };
});
const { canTranscode, buildTranscodedUrl } = await import("./stremio-server");
const remote = (url: string) => data.set("harbor.settings", JSON.stringify({ remoteStreamServerUrl: url }));

const FILM = "https://debrid.test/film.mkv";
beforeEach(() => {
  data.clear();
  asked.length = 0;
  own.running = false;
  answers = true;
});

it("asks the Stremio app on this PC, and the server of the viewer when there is one", async () => {
  expect(await canTranscode(FILM)).toBe(true);
  remote("http://192.168.1.20:11470");
  expect(await canTranscode(FILM)).toBe(true);
  expect(asked).toEqual(["http://127.0.0.1:11470/settings", "http://192.168.1.20:11470/settings"]);
  expect(buildTranscodedUrl(FILM)).toMatch(/^http:\/\/192\.168\.1\.20:11470\/hlsv2\//);
  answers = false;
  expect(await canTranscode(FILM)).toBe(false);
});

it("knows that Harbor's own server on that port does not convert", async () => {
  own.running = true;
  expect(await canTranscode(FILM)).toBe(false);
  remote("http://192.168.1.20:11470");
  expect(await canTranscode(FILM)).toBe(true);
});

it("does not send another machine an address of this one", async () => {
  remote("http://192.168.1.20:11470");
  expect(await canTranscode("http://127.0.0.1:52001/stream/abc/0")).toBe(false);
  expect(asked).toEqual([]);
});
