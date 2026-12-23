import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackInfo } from "@/lib/player/bridge";
import type { EmbeddedEvents } from "./embedded";
import type { ArabicCue } from "./engine";
import { createGoogle } from "./google";
import type { RawCue } from "./lines";
import type { LiveMode } from "./live";
import { ArabicSession, type SessionStart } from "./session";
import type { SubsState } from "./state";
import { isOurTrack, pickSource } from "./tracks";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const track = (id: string, lang: string, more: Partial<TrackInfo> = {}): TrackInfo => ({ id, lang, label: lang, kind: "subtitle", selected: false, codec: "SUBRIP", ...more });
const lines: RawCue[] = [{ start: 1, end: 3, text: "Hello." }, { start: 5, end: 6, text: "Go." }];

/** A player with tracks, and everything the session is given. */
function setup(tracks: TrackInfo[], start: Partial<SessionStart> = {}, opts: { googleDown?: boolean; native?: boolean } = {}) {
  const w = {
    tracks,
    mode: "off" as LiveMode,
    modes: [] as LiveMode[],
    cues: [] as ArabicCue[],
    state: {} as Partial<SubsState>,
    files: [] as string[],
    embedded: null as { index: number; events: EmbeddedEvents } | null,
    external: [] as string[],
    googleDown: opts.googleDown ?? false,
    audioLang: "en" as string | undefined,
    open: true,
  };
  const session = new ArabicSession(
    {
      now: Date.now,
      position: () => 0,
      gemini: null,
      google: createGoogle(async (_u, form) =>
        w.googleDown ? { status: 429, body: "" } : { status: 200, body: JSON.stringify(new URLSearchParams(form).getAll("q").map((q) => [`ع ${q}`, "en"])) },
      ),
      log: () => {},
      select: (id) => (w.tracks = w.tracks.map((t) => ({ ...t, selected: t.id === id }))),
      addTrack: async (path) => {
        w.tracks = [...w.tracks.map((t) => ({ ...t, selected: false })), track(`n${w.files.length}`, "ar", { external: true, externalFilename: path, selected: true })];
        return true;
      },
      removeTrack: (id) => (w.tracks = w.tracks.filter((t) => t.id !== id)),
      blocked: () => false,
      original: (t) => t[0]?.id ?? null,
      load: async () => null,
      save: () => {},
      writeFile: async (_c, variant) => (w.files.push(`v${variant}`), `/cache/ai-subs/x${variant}.srt`),
      readExternal: async (url) => (w.external.push(url), url === "bad" ? [] : lines),
      openEmbedded: (index, events) => ((w.embedded = { index, events }), { follow() {}, pause() {}, stop() {} }),
      setMode: (m) => (m !== w.mode && w.modes.push(m), (w.mode = m)),
      setCues: (c) => (w.cues = c),
      setState: (s) => (w.state = s ? { ...w.state, ...s } : {}),
    },
    { url: "u", title: "T", auto: true, choice: null, searched: false, ...start },
  );
  const run = async (sec: number) => {
    for (let i = 0; i < sec * 2; i++) {
      session.update({ open: w.open, tracks: w.tracks, audioLang: w.audioLang, playing: true, native: opts.native ?? false });
      await vi.advanceTimersByTimeAsync(500);
    }
  };
  const selected = () => w.tracks.find((t) => t.selected)?.id ?? null;
  return { w, session, run, selected };
}

describe("which subtitle is translated", () => {
  const none = new Set<string>();
  const id = (r: ReturnType<typeof pickSource>) => (r.kind === "use" ? r.track.id : r.kind === "none" ? r.why : r.kind);
  it("follows the order of the plan", () => {
    const all = [
      track("forced", "eng", { forced: true }), track("signs", "eng", { title: "Signs & Songs" }), track("pgs", "eng", { codec: "HDMV_PGS_SUBTITLE" }),
      track("ext", "en", { external: true }), track("fr", "fre"), track("ja", "jpn"), track("sdh", "eng", { title: "SDH" }), track("en", "eng"),
    ];
    const without = (...ids: string[]) => all.filter((t) => !ids.includes(t.id));
    expect(id(pickSource(all, "ja", true, none))).toBe("en");
    expect(id(pickSource(without("en"), "ja", true, none))).toBe("sdh");
    expect(id(pickSource(without("en", "sdh"), "ja", true, none))).toBe("ja");
    expect(id(pickSource(without("en", "sdh", "ja"), "ja", true, none))).toBe("ext");
    expect(id(pickSource(without("en", "sdh", "ja", "ext"), "ja", true, none))).toBe("wait");
    expect(id(pickSource(without("en", "sdh", "ja", "ext"), "ja", false, none))).toBe("fr");
    expect(id(pickSource(without("en", "sdh", "ja", "ext", "fr"), "ja", false, none))).toBe("images");
    expect(id(pickSource([], "ja", false, none))).toBe("nothing");
  });
});

describe("session", () => {
  it("hides English, reads the built-in subtitle, and shows Arabic as a track", async () => {
    const { w, run, selected } = setup([track("1", "jpn"), track("2", "eng", { selected: true })]);
    expect(w.mode).toBe("pending");
    await run(1);
    expect(selected()).toBeNull();
    expect(w.embedded!.index).toBe(1);
    w.embedded!.events.add(lines, 0, 60);
    await run(1);
    expect(w.cues.map((c) => c.text)).toEqual(["ع Hello.", "ع Go."]);
    expect(isOurTrack(w.tracks.find((t) => t.selected))).toBe(true);
    await run(1);
    expect(w.mode).toBe("on");
    expect(w.modes).toEqual(["pending", "on"]);
  });

  it("holds the screen while the file is still opening", async () => {
    const { w, run } = setup([], { searched: true });
    w.open = false;
    await run(3);
    expect(w.mode).toBe("pending");
    w.open = true;
    await run(1);
    expect([w.mode, w.state.phase]).toEqual(["off", "nothing"]);
  });

  it("uses a ready Arabic subtitle and sends nothing", async () => {
    const { w, run, selected } = setup([track("1", "eng", { selected: true }), track("2", "ara")]);
    await run(2);
    expect(selected()).toBe("2");
    expect(w.mode).toBe("off");
    expect(w.embedded).toBeNull();
  });

  it("switches to an Arabic subtitle that arrives later", async () => {
    const { w, run, selected } = setup([track("1", "eng")]);
    await run(1);
    w.embedded!.events.add(lines, 0, 60);
    await run(2);
    w.tracks = [...w.tracks, track("9", "ar", { external: true, url: "https://x/ar.srt" })];
    await run(1);
    expect(selected()).toBe("9");
    expect(w.mode).toBe("off");
  });

  it("respects a choice made for this title before", async () => {
    for (const choice of ["off", "other"] as const) {
      const { w, run, selected } = setup([track("1", "eng", { selected: true })], { choice });
      await run(2);
      expect([w.mode, selected(), w.embedded]).toEqual(["off", "1", null]);
    }
  });

  it("steps back when the viewer chooses something else, and returns on request", async () => {
    const { w, session, run, selected } = setup([track("1", "eng")]);
    await run(1);
    w.embedded!.events.add(lines, 0, 60);
    await run(2);
    w.tracks = w.tracks.map((t) => ({ ...t, selected: t.id === "1" }));
    session.signal({ type: "picked", off: false, ours: false });
    await run(3);
    expect([w.mode, selected()]).toEqual(["off", "1"]);
    session.signal({ type: "translate" });
    await run(2);
    expect(w.mode).toBe("on");
    w.tracks = w.tracks.map((t) => ({ ...t, selected: false }));
    await run(2); // turned off without a signal
    expect([w.mode, selected()]).toEqual(["off", null]);
  });

  it("leaves a file added by the viewer alone", async () => {
    const { w, run, selected } = setup([track("1", "eng")]);
    await run(1);
    w.tracks = [...w.tracks, track("5", "", { external: true, externalFilename: "/films/mine.srt", selected: true })];
    await run(3);
    expect([w.mode, selected()]).toEqual(["off", "5"]);
  });

  it("goes to the next source when one cannot be read or is too slow", async () => {
    const { w, run } = setup([track("1", "eng"), track("2", "en", { external: true, url: "bad" }), track("3", "en", { external: true, url: "good" })]);
    await run(1);
    w.embedded!.events.failed("no stream");
    await run(2);
    expect(w.external).toEqual(["bad", "good"]);
    expect(w.mode).toBe("on");

    const slow = setup([track("1", "eng"), track("3", "en", { external: true, url: "good" })]);
    await slow.run(11);
    expect(slow.w.external).toEqual([]);
    await slow.run(3);
    expect(slow.w.external).toEqual(["good"]);
  });

  it("tries a failed source again, and keeps the original until lines come", async () => {
    const { w, run, selected } = setup([track("1", "eng", { selected: true })], { searched: true });
    await run(1);
    const first = w.embedded!;
    first.events.failed("no data from the source");
    await run(1);
    expect([w.mode, selected()]).toEqual(["off", "1"]);
    await run(22);
    expect(w.embedded).not.toBe(first);
    expect([w.mode, selected()]).toEqual(["off", "1"]);
    w.embedded!.events.add(lines, 0, 60);
    await run(2);
    expect(w.mode).toBe("on");
  });

  it("shows picture subtitles as they are, with the reason", async () => {
    const { w, session, run, selected } = setup([track("1", "eng", { codec: "HDMV_PGS_SUBTITLE", selected: true })]);
    await run(3);
    expect([w.mode, selected(), w.state.phase]).toEqual(["pending", null, "looking"]);
    session.signal({ type: "searched", url: "u" });
    await run(1);
    expect([w.mode, selected(), w.state.phase]).toEqual(["off", "1", "images"]);
    w.tracks = [...w.tracks, track("4", "en", { external: true, url: "good" })];
    await run(3);
    expect(w.mode).toBe("on");
  });

  it("shows the original only after no translator has answered for long", async () => {
    const { w, run, selected } = setup([track("1", "eng", { selected: true })], {}, { googleDown: true });
    await run(1);
    w.embedded!.events.add(lines, 0, 60);
    await run(30);
    expect([w.mode, selected()]).toEqual(["pending", null]);
    await run(15);
    expect([w.mode, selected(), w.state.problem]).toEqual(["off", "1", "google-busy"]);
    w.googleDown = false;
    await run(130);
    expect(w.mode).toBe("on");
  });

  it("does nothing for Arabic films", async () => {
    const { w, run } = setup([track("1", "eng")]);
    w.audioLang = "ar";
    await run(2);
    expect([w.mode, w.embedded]).toEqual(["off", null]);
  });

  it("reloads the file for players that draw it themselves", async () => {
    const { w, run } = setup([track("1", "eng")], {}, { native: true });
    await run(1);
    w.embedded!.events.add([lines[0]], 0, 4);
    await run(2);
    w.embedded!.events.add([lines[1]], 0, 60);
    await run(8);
    expect(w.files).toEqual(["v0", "v1"]);
    const ours = w.tracks.filter(isOurTrack);
    expect(ours).toHaveLength(1);
    expect(ours[0]).toMatchObject({ selected: true, externalFilename: "/cache/ai-subs/x1.srt" });
    expect(w.mode).toBe("on");
  });
});
