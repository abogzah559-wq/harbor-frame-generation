import { useRef, type RefObject } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { emptySnapshot, type PlayerBridge, type PlayerSnapshot } from "@/lib/player/bridge";
import { renderHook } from "@/lib/testing/render-hook";
import type { PlayerSrc } from "@/lib/view";
import { useAutoRetry } from "./use-auto-retry";

const wait = vi.hoisted(() => ({ debrid: (_: object) => {}, probe: (_: boolean) => {} }));
vi.mock("@/lib/settings", async () => {
  const { DEFAULT } = await import("@/lib/settings/defaults");
  return { useSettings: () => ({ settings: DEFAULT, update: () => {} }) };
});
vi.mock("@/lib/streams/resolve", () => ({ resolveStream: async () => ({ ok: false }), resolveViaDebrids: () => new Promise((done) => (wait.debrid = done)) }));
vi.mock("@/lib/stremio-server", async (real) => ({ ...(await real<object>()), probeStremioServer: () => new Promise((done) => (wait.probe = done)) }));
vi.mock("mpegts.js", () => ({ default: {} }));
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const src = (url: string) => ({ url, title: url, meta: { id: "tt1", type: "movie", name: "Film" }, streamRef: { infoHash: "abc", cachedSlugs: ["rd"] } }) as unknown as PlayerSrc;
const failed = (url: string) => ({ ...emptySnapshot, status: "error", errorCode: "decode", source: { url } }) as PlayerSnapshot;
const plays = (url: string) => ({ ...emptySnapshot, status: "playing", errorCode: null, durationSec: 5000, source: { url } }) as PlayerSnapshot;
const found = { ok: true, via: "rd", data: { url: "from-debrid", subtitles: [], notWebReady: true } };

const openPicker = vi.fn();
const bridge = { load: vi.fn(async () => {}), destroy: vi.fn(), play: async () => {} };
let ref: RefObject<PlayerBridge | null>;

type Props = { src: PlayerSrc; snap: PlayerSnapshot; debrids: object[] };
const start = (props: Props) =>
  renderHook((p: Props) => {
    ref = useRef(bridge as unknown as PlayerBridge);
    return useAutoRetry({
      bridgeRef: ref, stremioServerTranscode: true, instantPlay: false, inRoom: false, selfFrameReadyRef: { current: false },
      openPicker, engineFailure: false, isP2pEngine: false, engineStats: null, ...p,
    } as unknown as Parameters<typeof useAutoRetry>[0]);
  }, props);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

it("a source that failed is found again through the debrid account", async () => {
  const h = await start({ src: src("A"), snap: failed("A"), debrids: [{}] });
  await h.act(() => wait.debrid(found));
  expect(bridge.load).toHaveBeenCalledWith(expect.objectContaining({ url: "from-debrid" }));
  await h.unmount();
});

it("a link found while the failed source is being loaded again is used", async () => {
  const h = await start({ src: src("A"), snap: failed("A"), debrids: [{}] });
  await h.rerender({ src: src("A"), snap: { ...failed("A"), errorCode: null, status: "loading" }, debrids: [{}] });
  await h.act(() => wait.debrid(found));
  expect(bridge.load).toHaveBeenCalledWith(expect.objectContaining({ url: "from-debrid" }));
  await h.unmount();
});

it.each([["found", found], ["not found", { ok: false }]])("an answer (%s) that comes too late touches nothing", async (_, answer) => {
  const untouched = () => expect([bridge.load, bridge.destroy, openPicker].map((f) => f.mock.calls.length)).toEqual([0, 0, 0]);
  for (const now of ["B", "A"]) {
    const h = await start({ src: src("A"), snap: failed("A"), debrids: [{}] });
    await h.rerender({ src: src(now), snap: plays(now), debrids: [{}] });
    await h.act(() => wait.debrid(answer));
    untouched();
    await h.unmount();
  }
  const left = await start({ src: src("A"), snap: failed("A"), debrids: [{}] });
  await left.unmount();
  ref.current = null;
  await left.act(() => wait.debrid(answer));
  untouched();
});

it("leaving while the converter is looked for does not open the source list", async () => {
  const h = await start({ src: src("A"), snap: failed("A"), debrids: [] });
  await h.rerender({ src: src("A"), snap: { ...failed("A"), errorCode: null, status: "loading" }, debrids: [] });
  await h.rerender({ src: src("A"), snap: failed("A"), debrids: [] });
  await h.unmount();
  ref.current = null;
  await h.act(() => wait.probe(false));
  expect(openPicker).not.toHaveBeenCalled();
});
