// The subtitle hooks together, with the real mpv bridge on a stand-in for mpv.
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readPlayerPrefs, writePlayerPrefs } from "@/lib/player-prefs";
import type { PlayerBridge } from "@/lib/player/bridge";
import { DEFAULT } from "@/lib/settings/defaults";
import type { Settings } from "@/lib/settings";
import { arabicOwnsScreen } from "@/lib/subtitles/ai/live";
import { sendSubsSignal } from "@/lib/subtitles/ai/state";
import type { SubResult } from "@/lib/subtitles/types";
import { fakeMpv } from "@/lib/testing/fake-mpv";
import { renderHook } from "@/lib/testing/render-hook";
import type { PlayerSrc } from "@/lib/view";
import { addOwnSubtitle } from "../viewer-subtitle";
import { useArabicSubtitles } from "./use-arabic-subtitles";
import { useBridgeLoad } from "./use-bridge-load";
import { useLoadedSource } from "./use-loaded-source";
import { usePlaybackControls } from "./use-playback-controls";
import { usePlayerBridge } from "./use-player-bridge";
import { useTrackAutoload } from "./use-track-autoload";

/** What versions before boost-20 left for a few titles. */
const LEFT = vi.hoisted(() => {
  const left = {
    "tt-off": { subsOff: true, rate: 1.25, subDelaySec: 0.4, audioLang: "eng", updatedAt: 1 },
    "tt-own": { subLang: "eng", subsOff: false, ownSubLang: true, updatedAt: 1 },
    "tt-lang": { subLang: "eng", subsOff: false, updatedAt: 1 },
    "kitsu:7": { subsOff: true, ownSubLang: true, subLang: "jpn", updatedAt: 1 },
  };
  const data = new Map([["harbor.player.prefs.v1", JSON.stringify(left)]]);
  vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) });
  return left;
});
const world = vi.hoisted(() => ({ mpv: null as unknown as ReturnType<typeof import("@/lib/testing/fake-mpv").fakeMpv>, found: [] as unknown[], searches: 0, slowSearchMs: 0, slowLibraryMs: 0, lines: [] as unknown[] }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: (cmd: string, args?: Record<string, unknown>) => world.mpv.invoke(cmd, args) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: (event: string, cb: (e: { payload: unknown }) => void) => world.mpv.listen(event, cb) }));
vi.mock("@/lib/settings", async () => {
  const { DEFAULT } = await import("@/lib/settings/defaults");
  return { useSettings: () => ({ settings: DEFAULT, update: () => {} }) };
});
vi.mock("@/lib/stremio", () => ({ libraryGetOne: async () => (await new Promise((r) => setTimeout(r, world.slowLibraryMs)), null), cloudWriteId: () => "", episodeFromVideoId: () => null }));
vi.mock("./use-stremio-sync", () => ({ videoIdFor: () => null }));
vi.mock("@/lib/providers/tmdb", () => ({ tmdbImdbId: async () => null }));
vi.mock("@/lib/subtitles/addon-source", () => ({ gatherSubtitleAddons: async () => [] }));
vi.mock("@/lib/subtitles/search", () => ({
  searchSubtitles: async () => {
    world.searches++;
    if (world.slowSearchMs) await new Promise((r) => setTimeout(r, world.slowSearchMs));
    return world.found;
  },
}));
vi.mock("@/lib/subtitles/extract", () => ({ resolveReadableUrl: async (url: string) => url, getCuesAnySource: async () => ({ ok: false, reason: "none" }) }));
vi.mock("@/lib/subtitles/parser", () => ({ fetchAndParse: async () => world.lines }));
vi.mock("../player-utils", async () => {
  const { createMpvBridge } = await import("@/lib/player/mpv");
  return { pickBridge: async () => ({ engine: "mpv", bridge: { ...createMpvBridge(), attach: () => {} } }) };
});
vi.mock("@/lib/subtitles/ai/google", async (original) => {
  const { createGoogle } = await original<typeof import("@/lib/subtitles/ai/google")>();
  return {
    createGoogle: () =>
      createGoogle(async (_url, form) => ({ status: 200, body: JSON.stringify(new URLSearchParams(form).getAll("q").map((q) => [`ع ${q}`, "en"])) })),
  };
});

const AUDIO = { id: 1, type: "audio", lang: "eng" } as const;
const ENGLISH = { id: 1, type: "sub", lang: "eng", codec: "subrip", default: true } as const;
const FRENCH = { id: 2, type: "sub", lang: "fre", codec: "subrip" } as const;
const settings: Settings = { ...DEFAULT, preferredSubLangs: ["Arabic", "English"], preferredAudioLangs: [], subtitleAutoSync: false, aiAutoTranslate: true, subtitlesOffByDefault: false };
const film = (url: string, more: Partial<PlayerSrc> = {}): PlayerSrc => ({ url, title: "Film", imdbId: "tt1", imdbIdVerified: true, startFromZero: true, meta: { id: "tt1", type: "movie", name: "Film" }, ...more }) as PlayerSrc;
const found = (lang: string, name: string): SubResult => ({ id: name, lang, url: `https://subs.example/${name}`, source: "addon", title: name });

function usePlayer({ src, settings }: { src: PlayerSrc; settings: Settings }) {
  const bridgeRef = { current: null as PlayerBridge | null };
  const refs = useStable(() => ({ bridgeRef, mount: { current: {} as HTMLDivElement }, off: { current: false }, opened: { current: null as string | null } }));
  const season = src.episode?.season;
  const episode = src.episode?.episode;
  const { snap, engine, bridgeReady, bridgeKey } = usePlayerBridge({ bridgeRef: refs.bridgeRef, videoMountRef: refs.mount, src, settings });
  const title = `${src.url}|${season ?? ""}|${episode ?? ""}`;
  const loaded = useLoadedSource(title, snap.source);
  useTrackAutoload({ bridgeRef: refs.bridgeRef, src, title, loaded, snap, engine, settings, authKey: null });
  useArabicSubtitles({ bridgeRef: refs.bridgeRef, bridgeReady, src, title, loaded, snap, settings, season, episode, subsDrawnByMpv: false });
  useBridgeLoad({ bridgeRef: refs.bridgeRef, inRoomRef: refs.off, isHostRef: refs.off, bridgeReady, bridgeKey, src, transcodedUrl: null, openedRef: refs.opened, season, episode, authKey: "k" });
  const { rememberSubChoice } = usePlaybackControls({ bridgeRef: refs.bridgeRef, snapRef: { current: snap }, metaId: src.meta.id, castDevice: null } as unknown as Parameters<typeof usePlaybackControls>[0]);
  return { bridge: refs.bridgeRef, snap, rememberSubChoice };
}
function useStable<T>(make: () => T): T {
  const ref = useRef<T | null>(null);
  return (ref.current ??= make());
}

/** A film being played. */
async function play(src: PlayerSrc, files: ReturnType<typeof fakeMpv>["files"], more: Partial<Settings> = {}) {
  world.mpv = fakeMpv();
  const { mpv } = world;
  mpv.files = files;
  const props = { src, settings: { ...settings, ...more } };
  const player = await renderHook(usePlayer, props);
  const wait = (sec: number) => player.act(() => vi.advanceTimersByTimeAsync(sec * 1000));
  await wait(0.3);
  const reads = () => mpv.called("subtitle_stream_start");
  return {
    mpv,
    wait,
    reads,
    bridge: () => player.result.current.bridge.current!,
    next: (src: PlayerSrc) => player.rerender({ ...props, src }),
    /** What the viewer does in the menu. */
    choose: (id: number | null) =>
      player.act(() => {
        const { snap, bridge, rememberSubChoice } = player.result.current;
        bridge.current!.setSubtitleTrack(id === null ? null : String(id));
        rememberSubChoice(id === null ? null : snap.subtitleTracks.find((t) => t.id === String(id)));
      }),
    /** The viewer adds a file or a search result. */
    add(url: string, lang?: string) {
      const { bridge, rememberSubChoice } = player.result.current;
      return addOwnSubtitle(bridge.current, { url, lang, title: url }, rememberSubChoice);
    },
    /** ffmpeg gives all lines of the running read. */
    read: (...texts: string[]) =>
      player.act(() => {
        const cues = texts.map((text, i) => ({ start: 1 + i * 4, end: 3 + i * 4, text }));
        mpv.emit("subs://lines", { id: reads().at(-1)!.id, cues, upTo: null, done: "eof", error: null });
      }),
    act: player.act,
    close: player.unmount,
  };
}
const arabicShown = (mpv: ReturnType<typeof fakeMpv>) => /ai-subs/.test(mpv.selected()?.["external-filename"] ?? "") && arabicOwnsScreen();

let player: Awaited<ReturnType<typeof play>>;
let day = Date.UTC(2030, 0, 1);
beforeEach(() => {
  vi.useFakeTimers({ now: (day += 86_400_000) }); // pauses between downloads outlive a test
  for (const level of ["warn", "info", "error"] as const) vi.spyOn(console, level).mockImplementation(() => {});
  Object.assign(world, { found: [], searches: 0, slowSearchMs: 0, slowLibraryMs: 0, lines: [] });
  writePlayerPrefs("tt1", { rate: undefined, subDelaySec: undefined, audioLang: undefined, subLang: undefined, subChoice: undefined });
});
afterEach(async () => {
  await player.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("brings Arabic and the found subtitles back after the same file is opened again", async () => {
  world.found = [found("English", "a.srt"), found("English", "b.srt")];
  player = await play(film("http://x/film.mkv"), { "http://x/film.mkv": [AUDIO, ENGLISH] });
  const { mpv, wait, reads, read, bridge, act } = player;
  await wait(4);
  await read("Hello.");
  await wait(4);
  expect(arabicShown(mpv)).toBe(true);
  expect(mpv.subs()).toHaveLength(4);

  await act(() => bridge().load({ url: "http://x/film.mkv" })); // the PC woke up
  await wait(6);
  expect(arabicShown(mpv)).toBe(true);
  expect(mpv.subs()).toHaveLength(4);
  expect([reads().length, world.searches]).toEqual([1, 1]);
});

it("reads the built-in subtitle of the source that is playing", async () => {
  player = await play(film("http://x/a.mkv", { headers: { cookie: "a" } }), { "http://x/a.mkv": [AUDIO, ENGLISH], "http://x/b.mkv": [AUDIO, FRENCH, { ...ENGLISH, id: 3 }] });
  const { mpv, wait, reads, read, bridge, act } = player;
  await wait(1);
  expect(reads()).toMatchObject([{ source: "http://x/a.mkv", streamIndex: 0, headers: { cookie: "a" } }]);
  await read("Hello.");
  await wait(2);
  await act(() => bridge().load({ url: "http://x/b.mkv" }));
  await wait(2);
  expect(reads().at(-1)).toMatchObject({ source: "http://x/b.mkv", streamIndex: 1, headers: null });
  await read("Hello.", "Go.");
  await wait(2);
  expect(arabicShown(mpv)).toBe(true);
});

it("gives the next episode Arabic of its own", async () => {
  world.slowLibraryMs = 200; // the episode before stays open until the position is known
  const episode = (n: number) => film(`http://x/e${n}.mkv`, { startFromZero: false, episode: { season: 1, episode: n } as PlayerSrc["episode"] });
  player = await play(episode(1), { "http://x/e1.mkv": [AUDIO, ENGLISH], "http://x/e2.mkv": [AUDIO, FRENCH, { ...ENGLISH, id: 3 }] });
  const { mpv, wait, reads, read, next } = player;
  await wait(1);
  await read("Hello.");
  await wait(2);
  expect(arabicShown(mpv)).toBe(true);
  world.slowLibraryMs = 3000;
  await next(episode(2));
  await wait(6);
  expect(reads().map((r) => [r.source, r.streamIndex])).toEqual([["http://x/e1.mkv", 0], ["http://x/e2.mkv", 1]]);
  await read("Second.");
  await wait(2);
  expect(arabicShown(mpv)).toBe(true);
});

it("does not add a subtitle of the episode before to the next one", async () => {
  const episode = (n: number) => film(`http://x/e${n}.mkv`, { episode: { season: 1, episode: n } as PlayerSrc["episode"] });
  world.found = [found("English", "e1.srt")];
  world.slowSearchMs = 1000;
  player = await play(episode(1), { "http://x/e1.mkv": [AUDIO], "http://x/e2.mkv": [AUDIO] });
  const { mpv, wait, next } = player;
  mpv.answers.sub_download = async ({ url }) => {
    if (url === "https://subs.example/e1.srt") await new Promise((r) => setTimeout(r, 5000));
    return `C:\\temp\\harbor-subs\\${String(url).split("/").pop()}`;
  };
  await wait(2);
  expect(mpv.called("sub_download")).toHaveLength(1);
  world.found = [found("English", "e2.srt")];
  await next(episode(2));
  await wait(10);
  expect(mpv.subs().map((t) => t.title).filter((t) => t?.endsWith(".srt"))).toEqual(["e2.srt"]);
});

it("never replaces a subtitle the viewer picked", async () => {
  world.found = [found("English", "a.srt"), found("English", "b.srt"), found("Arabic", "c.srt")];
  world.slowSearchMs = 3000;
  player = await play(film("http://x/film.mkv"), { "http://x/film.mkv": [AUDIO, ENGLISH, FRENCH] });
  const { mpv, wait, choose, bridge, act } = player;
  await wait(1);
  expect(mpv.selected()).toBeNull();
  await choose(1);
  await wait(10);
  expect(mpv.subs()).toHaveLength(5);
  expect([mpv.selected()?.id, arabicOwnsScreen()]).toEqual([1, false]);

  await act(() => bridge().load({ url: "http://x/film.mkv" }));
  await wait(10);
  expect([mpv.selected()?.id, mpv.subs().length, arabicOwnsScreen()]).toEqual([1, 5, false]);
});

it("brings a file back that the viewer added", async () => {
  world.found = [found("English", "a.srt"), found("Arabic", "c.srt")];
  player = await play(film("http://x/film.mkv"), { "http://x/film.mkv": [AUDIO, ENGLISH], "http://x/other.mkv": [AUDIO, ENGLISH] }, { subtitlesOffByDefault: true });
  const { mpv, wait, bridge, act } = player;
  await wait(8);
  expect(mpv.selected()).toBeNull();
  const own = "D:\\films\\mine.srt";
  await act(() => player.add(own));
  await wait(1);
  expect(mpv.selected()?.["external-filename"]).toBe(own);
  for (const url of ["http://x/film.mkv", "http://x/other.mkv"]) {
    await act(() => bridge().load({ url }));
    await wait(8);
    expect(mpv.selected()?.["external-filename"]).toBe(own);
    expect([mpv.subs().length, arabicOwnsScreen()]).toEqual([4, false]);
  }
});

it("does not take the preview of the timing editor for a choice", async () => {
  player = await play(film("http://x/film.mkv"), { "http://x/film.mkv": [AUDIO, ENGLISH] }, { aiAutoTranslate: false });
  const { mpv, wait, bridge, act } = player;
  await wait(8);
  expect(mpv.selected()?.id).toBe(1);
  await act(() => bridge().addSubtitle("C:\\temp\\harbor-subs\\preview.srt", undefined, "Preview", true));
  await wait(1);
  await act(() => bridge().load({ url: "http://x/film.mkv" }));
  await wait(8);
  expect(mpv.subs().some((t) => t.title === "Preview")).toBe(false);
  expect(mpv.selected()?.id).toBe(1);
});

it("uses the copy on this PC when the site of a picked subtitle refuses", async () => {
  world.found = [found("Spanish", "es.srt")];
  player = await play(film("http://x/film.mkv"), { "http://x/film.mkv": [AUDIO, ENGLISH] });
  const { mpv, wait, bridge, act } = player;
  await wait(8);
  await act(() => player.add("https://subs.example/es.srt", "spa"));
  await wait(2);
  const file = "C:\\temp\\harbor-subs\\es.srt";
  expect(mpv.selected()?.["external-filename"]).toBe(file);
  mpv.answers.sub_download = async () => {
    throw "status 403";
  };
  await act(() => bridge().load({ url: "http://x/film.mkv" }));
  await wait(8);
  expect(mpv.selected()?.["external-filename"]).toBe(file);
});

it("keeps subtitles off after the file is opened again", async () => {
  player = await play(film("http://x/film.mkv"), { "http://x/film.mkv": [AUDIO, ENGLISH] });
  const { mpv, wait, choose, read, bridge, act } = player;
  await wait(1);
  await read("Hello.");
  await wait(2);
  await choose(null);
  await act(() => bridge().load({ url: "http://x/film.mkv" }));
  await wait(4);
  expect([mpv.selected(), arabicOwnsScreen()]).toEqual([null, false]);
});

describe("subtitles turned off while Arabic is on its way", () => {
  const slow = (cmd: "subtitle_cache_write" | "mpv_sub_add") => {
    player.mpv.answers[cmd] = async (args) => {
      await new Promise((r) => setTimeout(r, 3000));
      delete player.mpv.answers[cmd];
      return player.mpv.invoke(cmd, args);
    };
  };
  const off = () => expect([player.mpv.selected(), arabicOwnsScreen(), readPlayerPrefs("tt1")?.subChoice]).toEqual([null, false, "off"]);
  beforeEach(async () => {
    player = await play(film("http://x/film.mkv"), { "http://x/film.mkv": [AUDIO, ENGLISH] });
    await player.wait(1);
    expect([player.mpv.selected(), arabicOwnsScreen()]).toEqual([null, true]);
  });

  it("before a line of it was read", async () => {
    await player.choose(null);
    await player.read("Hello.");
    await player.wait(60);
    off();
    expect(player.mpv.subs()).toHaveLength(1);
  });

  it.each(["subtitle_cache_write", "mpv_sub_add"] as const)("while its file is on the way (%s)", async (step) => {
    slow(step);
    await player.read("Hello.");
    await player.wait(2);
    expect(player.mpv.called(step)).not.toHaveLength(0);
    await player.choose(null);
    await player.wait(60);
    off();
  });
});

it("applies the subtitle chosen before the start each time the file is opened", async () => {
  const src = film("http://x/film.mkv", { subtitlePreselect: { off: false, url: "https://subs.example/z.srt", lang: "English", title: "z", byHand: true } });
  player = await play(src, { "http://x/film.mkv": [AUDIO, ENGLISH] });
  const { mpv, wait, bridge, act } = player;
  await wait(2);
  for (let i = 0; i < 2; i++) {
    expect(mpv.selected()?.title).toBe("z");
    await act(() => bridge().load({ url: "http://x/film.mkv" }));
    await wait(3);
  }
  expect(mpv.subs()).toHaveLength(2);
});

it("goes on translating by hand when another source is opened", async () => {
  player = await play(film("http://x/a.mkv"), { "http://x/a.mkv": [AUDIO, ENGLISH], "http://x/b.mkv": [AUDIO, ENGLISH] }, { aiAutoTranslate: false });
  const { mpv, wait, reads, read, bridge, act } = player;
  await wait(1);
  expect([reads().length, mpv.selected()?.id]).toEqual([0, 1]);
  await act(() => sendSubsSignal({ type: "translate" }));
  await wait(1);
  await read("Hello.");
  await wait(2);
  expect(arabicShown(mpv)).toBe(true);
  await act(() => bridge().load({ url: "http://x/b.mkv" }));
  await wait(2);
  await read("Hello.");
  await wait(2);
  expect(arabicShown(mpv)).toBe(true);
});

/** Something other than the viewer adds a subtitle and selects it: an addon, mpv, a tool. */
const arrivesSelected = (p: typeof player, url: string, lang: string) => p.act(() => p.mpv.invoke("mpv_sub_add", { url, lang, title: url, select: true }));

describe("Arabic starts by itself", () => {
  const FILE = "http://x/film.mkv";
  const translated = async () => {
    await player.wait(1);
    expect(player.reads()).toHaveLength(1);
    await player.read("Hello.");
    await player.wait(3);
    expect(arabicShown(player.mpv)).toBe(true);
  };

  for (const id of Object.keys(LEFT) as (keyof typeof LEFT)[]) {
    it(`whatever an older version saved for ${id}`, async () => {
      player = await play(film(FILE, { meta: { id, type: "movie", name: "Film" } as PlayerSrc["meta"] }), { [FILE]: [AUDIO, ENGLISH] });
      await translated();
      if (id === "tt-off") expect([player.mpv.set("speed"), player.mpv.set("sub-delay")]).toEqual([[1.25], [0.4]]);
    });
  }

  it("when an English subtitle is selected without a press, before and after", async () => {
    player = await play(film(FILE), { [FILE]: [AUDIO, ENGLISH] });
    await player.wait(2);
    await arrivesSelected(player, "C:\\temp\\addon-1.srt", "eng");
    await translated();
    await arrivesSelected(player, "C:\\temp\\addon-2.srt", "eng");
    await player.wait(2);
    expect(arabicShown(player.mpv)).toBe(true);
    await player.act(() => player.bridge().load({ url: FILE })); // the PC woke up
    await player.wait(5);
    expect(arabicShown(player.mpv)).toBe(true);
  });

  it("when mpv goes back to the default or a forced subtitle", async () => {
    player = await play(film(FILE), { [FILE]: [AUDIO, ENGLISH, { ...FRENCH, title: "Forced" }] });
    await translated();
    for (const id of [1, 2, "no"]) {
      await player.act(() => player.mpv.select(id));
      await player.wait(2);
      expect(arabicShown(player.mpv)).toBe(true);
    }
  });

  it("when the subtitles of an addon come late", async () => {
    world.found = [found("English", "a.srt")];
    world.slowSearchMs = 25_000;
    player = await play(film(FILE), { [FILE]: [AUDIO] });
    await player.wait(22);
    expect(arabicOwnsScreen()).toBe(false);
    world.lines = [{ start: 1, end: 3, text: "Hello." }];
    await player.wait(10);
    expect(arabicShown(player.mpv)).toBe(true);
  });

  it("when nothing was pressed on the page before the start", async () => {
    for (const subtitlePreselect of [{ off: true }, { off: false, url: "https://subs.example/z.srt", lang: "English", title: "z" }]) {
      player = await play(film(FILE, { subtitlePreselect }), { [FILE]: [AUDIO, ENGLISH] });
      await translated();
      await player.close();
    }
    player = await play(film(FILE), {});
  });

  it("in the next episode, after a file without a language was added to this one", async () => {
    const episode = (n: number) => film(`http://x/e${n}.mkv`, { episode: { season: 1, episode: n } as PlayerSrc["episode"] });
    player = await play(episode(1), { "http://x/e1.mkv": [AUDIO, ENGLISH], "http://x/e2.mkv": [AUDIO, ENGLISH] });
    await player.act(() => sendSubsSignal({ type: "translate" }));
    await translated();
    await player.act(() => player.add("D:\\films\\e1.srt"));
    await player.wait(2);
    expect([player.mpv.selected()?.["external-filename"], arabicOwnsScreen()]).toEqual(["D:\\films\\e1.srt", false]);
    await player.next(episode(2));
    await player.wait(2);
    expect(player.reads()).toHaveLength(2);
    await player.read("Hello.");
    await player.wait(3);
    expect(arabicShown(player.mpv)).toBe(true);
  });

  it("not for a title where the viewer turned subtitles off, until that is taken back", async () => {
    const episode = (n: number) => film(`http://x/e${n}.mkv`, { episode: { season: 1, episode: n } as PlayerSrc["episode"] });
    const files = { "http://x/e1.mkv": [AUDIO, ENGLISH], "http://x/e2.mkv": [AUDIO, ENGLISH] };
    player = await play(episode(1), files);
    await translated();
    await player.choose(null);
    await player.next(episode(2));
    await player.wait(4);
    expect([player.mpv.selected(), arabicOwnsScreen(), player.reads().length]).toEqual([null, false, 1]);
    await player.close();

    player = await play(episode(2), files); // another evening
    await player.wait(2);
    expect([player.mpv.selected(), player.reads().length]).toEqual([null, 0]);
    await player.act(() => sendSubsSignal({ type: "automatic" }));
    await translated();
    expect(readPlayerPrefs("tt1")?.subChoice).toBeUndefined();
  });

  it("not while a language is chosen for this title, until that is taken back", async () => {
    player = await play(film(FILE), { [FILE]: [AUDIO, ENGLISH, FRENCH] });
    await player.wait(1);
    await player.choose(2);
    await player.wait(3);
    expect([player.mpv.selected()?.id, arabicOwnsScreen()]).toEqual([2, false]);
    await player.close();
    player = await play(film(FILE), { [FILE]: [AUDIO, ENGLISH, FRENCH] });
    await player.wait(3);
    expect([player.mpv.selected()?.id, arabicOwnsScreen()]).toEqual([2, false]);
    await player.act(() => sendSubsSignal({ type: "automatic" }));
    await translated();
  });

  it("with the usual subtitle for whoever switched the translation off, also after going back", async () => {
    world.found = [found("Arabic", "c.srt")];
    player = await play(film(FILE), { [FILE]: [AUDIO, ENGLISH, FRENCH] }, { aiAutoTranslate: false, subtitleAutoUpgrade: true });
    await player.wait(8);
    expect(player.mpv.selected()?.title).toBe("c.srt");
    await player.choose(2);
    await player.wait(2);
    expect(player.mpv.selected()?.id).toBe(2);
    await player.act(() => sendSubsSignal({ type: "automatic" }));
    await player.wait(2);
    expect(player.mpv.selected()?.title).toBe("c.srt");
  });

  it("nothing takes the place of a file while the viewer adds it", async () => {
    player = await play(film(FILE), { [FILE]: [AUDIO, ENGLISH] });
    await translated();
    player.mpv.answers.sub_download = async () => (await new Promise((r) => setTimeout(r, 3000)), "C:\\temp\\harbor-subs\\mine.srt");
    await player.act(() => void player.add("https://subs.example/mine.srt", "eng"));
    await player.wait(8);
    expect([player.mpv.selected()?.title, arabicOwnsScreen()]).toEqual(["https://subs.example/mine.srt", false]);
  });

  it("and the log says so once", async () => {
    player = await play(film(FILE), { [FILE]: [AUDIO, ENGLISH] });
    await translated();
    await player.wait(20);
    await player.choose(null);
    await player.wait(20);
    const said = vi.mocked(console.warn).mock.calls.map(String).filter((line) => line.includes("[ai-sub] auto: "));
    expect(said).toEqual(["[ai-sub] auto: started (from the built-in en subtitle)", "[ai-sub] auto: skipped (the viewer turned subtitles off)"]);
    await player.close();
    player = await play(film("http://tv/1.ts", { isLive: true }), { "http://tv/1.ts": [AUDIO, ENGLISH] });
    await player.wait(3);
    expect(vi.mocked(console.warn).mock.calls.map(String)).toContain("[ai-sub] auto: skipped (a live channel)");
  });
});
