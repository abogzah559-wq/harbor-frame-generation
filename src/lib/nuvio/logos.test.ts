import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Meta } from "../cinemeta";

const V1 = "harbor.nuvio-logos.v1";
const V2 = "harbor.nuvio-logos.v2";
const BG = "harbor.nuvio-logo-bg.v3";

let kept: Map<string, string>;
let answer: { status: number; body: unknown };
let logoLoads: boolean;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  kept = new Map();
  logoLoads = true;
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
  vi.stubGlobal("window", { location: { href: "http://localhost/", hostname: "localhost" }, addEventListener: () => {}, setTimeout, clearTimeout });
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(answer.body), { status: answer.status }));
  vi.stubGlobal(
    "Image",
    class {
      onload = () => {};
      onerror = () => {};
      set src(_: string) {
        queueMicrotask(() => (logoLoads ? this.onload() : this.onerror()));
      }
    },
  );
  const pixels = { data: [255, 255, 255, 255] };
  vi.stubGlobal("document", { documentElement: { lang: "ar" }, createElement: () => ({ getContext: () => ({ drawImage: () => {}, getImageData: () => pixels }) }) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const HBO = { kind: "network", id: 49 } as const;
const load = () => import("./logos");
const film = (n: number, background?: string): Meta => ({ id: `tt${n}`, type: "movie", name: `${n}`, background });

it("what an older version kept as missing is looked up again", async () => {
  kept.set(V1, JSON.stringify({ "network:49": { url: null } }));
  answer = { status: 200, body: { logo_path: "/hbo.png" } };
  const { resolveLogo } = await load();
  expect(kept.has(V1)).toBe(false);
  expect(await resolveLogo("key", HBO)).toEqual({ url: "https://image.tmdb.org/t/p/w500/hbo.png", dark: false });
  await vi.advanceTimersByTimeAsync(600);
  expect(JSON.parse(kept.get(V2)!)["network:49"].url).toContain("hbo.png");
});

it("a missing logo is not kept for the next start", async () => {
  answer = { status: 200, body: { logo_path: null } };
  const { resolveLogo } = await load();
  expect(await resolveLogo("key", HBO)).toEqual({ url: null, dark: false });
  await vi.advanceTimersByTimeAsync(600);
  expect(kept.has(V2)).toBe(false);
});

it("a logo that could not be looked at is measured again", async () => {
  answer = { status: 200, body: { logo_path: "/hbo.png" } };
  logoLoads = false;
  const { resolveLogo } = await load();
  expect(await resolveLogo("key", HBO)).toBeNull();
  logoLoads = true;
  expect(await resolveLogo("key", HBO)).toMatchObject({ dark: false });
});

it("a picture kept for one folder is not given to another that is seen first", async () => {
  kept.set(BG, JSON.stringify({ "art:b": "1.jpg" }));
  const { findBackdrop, keptBackdrop } = await load();
  expect(await findBackdrop("art:a", async () => [film(1, "1.jpg"), film(2, "2.jpg")])).toBe("2.jpg");
  expect(keptBackdrop("art:b")).toBe("1.jpg");
});

it("two folders with one and the same picture keep it, whichever is seen first", async () => {
  kept.set(BG, JSON.stringify({ "art:a": "1.jpg", "art:b": "1.jpg" }));
  const { keptBackdrop } = await load();
  expect(keptBackdrop("art:b")).toBe("1.jpg");
  expect(keptBackdrop("art:a")).toBe("1.jpg");
});

it("the picture of a lesser title is not kept when a better one had no answer", async () => {
  vi.doMock("@/lib/anime-art", () => ({
    hasBackdrop: () => true,
    backdropKnown: () => false,
    titleBackdrop: async (m: Meta) => m.background,
  }));
  const { findBackdrop, keptBackdrop } = await load();
  expect(await findBackdrop("art:a", async () => [film(1), film(2, "2.jpg")])).toBe("2.jpg");
  expect(keptBackdrop("art:a")).toBe("2.jpg");
  await vi.advanceTimersByTimeAsync(600);
  expect(kept.has(BG)).toBe(false);
  vi.doUnmock("@/lib/anime-art");
});
