import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackInfo } from "@/lib/player/bridge";
import type { EmbeddedEvents } from "./embedded";
import type { ArabicCue } from "./engine";
import { createGoogle } from "./google";
import { GeminiError } from "./gemini";
import type { RawCue } from "./lines";
import type { LiveMode } from "./live";
import { ArabicSession, type SessionDeps, type SessionStart } from "./session";
import type { SubsState } from "./state";
import { isArabicTrack, isOurTrack, pickedTrack, pickSource } from "./tracks";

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
function setup(tracks: TrackInfo[], start: Partial<SessionStart> = {}, opts: { googleDown?: boolean; native?: boolean; gemini?: SessionDeps["gemini"] } = {}) {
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
    position: 0,
    /** What each written file holds. */
    written: new Map<string, string[]>(),
    /** How long writing a file takes. */
    writeMs: 0,
    translated: 0,
    closedFeeds: 0,
    addFails: false,
    held: false,
    log: [] as string[],
  };
  const session = new ArabicSession(
    {
      now: Date.now,
      position: () => w.position,
      gemini: opts.gemini ?? null,
      google: createGoogle(async (_u, form) => {
        const texts = new URLSearchParams(form).getAll("q");
        if (!w.googleDown) w.translated += texts.length;
        return w.googleDown ? { status: 429, body: "" } : { status: 200, body: JSON.stringify(texts.map((q) => [`ع ${q}`, "en"])) };
      }),
      log: (line) => void (line.startsWith("auto: ") && w.log.push(line)),
      select: (id) => (w.tracks = w.tracks.map((t) => ({ ...t, selected: t.id === id }))),
      addTrack: async (path) => {
        if (w.addFails) return false;
        w.tracks = [...w.tracks.map((t) => ({ ...t, selected: false })), track(`n${w.files.length}`, "ar", { external: true, externalFilename: path, selected: true })];
        return true;
      },
      removeTrack: (id) => (w.tracks = w.tracks.filter((t) => t.id !== id)),
      held: () => w.held,
      blocked: () => false,
      original: (t) => t[0]?.id ?? null,
      load: async () => null,
      save: () => {},
      writeFile: async (cues, variant) => {
        if (w.writeMs) await new Promise((r) => setTimeout(r, w.writeMs));
        const path = `/cache/ai-subs/x${variant}.srt`;
        w.files.push(`v${variant}`);
        w.written.set(path, cues.map((c) => c.text));
        return path;
      },
      readExternal: async (url) => (w.external.push(url), url === "bad" ? [] : lines),
      openEmbedded: (index, events) => ((w.embedded = { index, events }), { follow() {}, pause() {}, stop: () => void w.closedFeeds++ }),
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

it("takes only the entry for none as turning subtitles off", () => {
  const tracks = [track("1", "eng")];
  expect(pickedTrack(tracks, "1")).toBe(tracks[0]);
  expect(pickedTrack([], "1")).toEqual({ id: "1" });
  expect(pickedTrack(tracks, null)).toBeNull();
});

it("knows Arabic subtitles and our own", () => {
  const arabic = [["ara"], ["ar-SA"], ["Arabic (SDH)"], ["", "Arabic"], ["und", "Film العربية"], ["eng", "Arabic SDH"]];
  for (const [lang, title] of arabic) expect(isArabicTrack({ lang, title }), `${lang} ${title}`).toBe(true);
  for (const [lang, title] of [["eng"], ["eng", "Film.2020.ARABIC.1080p.WEB"], ["", "English"]]) expect(isArabicTrack({ lang, title }), `${lang} ${title}`).toBe(false);
  for (const url of ["C:\\x\\ai-subs\\a.srt", "/x/ai-subs/a.srt", "http://asset.localhost/C%3A%5Cx%5Cai-subs%5Ca.srt"]) expect(isOurTrack({ url })).toBe(true);
  expect(isOurTrack({ url: "https://x/ai-subs.srt" })).toBe(false);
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

  describe("with Gemini", () => {
    /** Gemini that answers after three seconds, or refuses. */
    const gemini = () => ({
      jobs: 0,
      down: false,
      async translate(job: { lines: string[] }) {
        this.jobs++;
        await new Promise((r) => setTimeout(r, 3000));
        if (this.down) throw new GeminiError("quota", "used up", 60_000);
        return { lines: job.lines.map((l) => `جيم ${l}`), names: new Map<string, string>(), usage: { input: 1, output: 1, thinking: 0, total: 2, requests: 1 }, model: "m" };
      },
    });
    const both = () => [track("1", "eng", { external: true, url: "good" }), track("2", "ara", { external: true, url: "ar", selected: true })];

    it("starts by itself although there is an Arabic subtitle, which stays on screen until Gemini's lines are here", async () => {
      const g = gemini();
      const { w, run, selected } = setup(both(), { searched: true }, { gemini: g as never });
      const seen: (string | null)[] = [];
      for (let i = 0; i < 16; i++) {
        await run(0.5);
        seen.push(selected());
      }
      expect(seen[0]).toBe("2");
      expect(new Set(seen)).toEqual(new Set(["2", "n1"])); // never empty, never English
      expect(selected()).toBe("n1");
      expect(w.mode).toBe("on");
      expect(w.cues.map((c) => c.text)).toEqual(["جيم Hello.", "جيم Go."]);
      expect(w.log).toEqual(["auto: started (from the downloaded en subtitle)"]);
      expect(w.tracks.some((t) => t.id === "2")).toBe(true);
    });

    it("does not wait for addons that may still bring an Arabic one", async () => {
      const g = gemini();
      const { run } = setup(both(), { searched: false }, { gemini: g as never });
      await run(1);
      expect(g.jobs).toBe(1);
    });

    it("leaves the ready one on screen while Gemini refuses, and takes over later", async () => {
      const g = gemini();
      g.down = true;
      const { w, run, selected } = setup(both(), { searched: true }, { gemini: g as never });
      await run(20);
      expect([selected(), w.mode, w.files.length]).toEqual(["2", "off", 0]);
      g.down = false;
      await run(90);
      expect([selected(), w.mode]).toEqual(["n1", "on"]);
    });

    it("stays with the ready one when Gemini is used up in the middle, also where the player draws the file", async () => {
      const g = gemini();
      const { w, run, selected } = setup([track("1", "eng"), track("2", "ara", { external: true, url: "ar", selected: true })], { searched: true }, { gemini: g as never, native: true });
      await run(1);
      const part = (from: number) => Array.from({ length: 60 }, (_, i) => ({ ...lines[0], start: from + i * 4, end: from + i * 4 + 3, text: `Line ${from + i}.` }));
      w.embedded!.events.add(part(0), 0, 240);
      await run(30);
      expect(selected()).toMatch(/^n/);
      g.down = true;
      const seen: (string | null)[] = [];
      for (let i = 1; i < 8; i++) {
        w.embedded!.events.add(part(i * 240), i * 240, (i + 1) * 240);
        w.position = i * 240 + 5;
        for (let k = 0; k < 14; k++) {
          await run(0.5);
          if (selected() !== seen.at(-1)) seen.push(selected());
        }
      }
      expect(seen.slice(seen.indexOf("2")), seen.join()).toEqual(["2"]);
      g.down = false;
      await run(90);
      expect(selected()).toMatch(/^n/);
    });

    it("leaves the ready one when there is nothing to translate, and says nothing", async () => {
      for (const more of [[], [track("3", "eng", { codec: "HDMV_PGS_SUBTITLE" })]]) {
        const { w, run, selected } = setup([track("2", "ara", { external: true, url: "ar" }), ...more], { searched: true }, { gemini: gemini() as never });
        await run(3);
        expect([selected(), w.mode, w.state.phase]).toEqual(["2", "off", "idle"]);
      }
    });

    it("keeps to the ready one where the viewer chose that before, until asked", async () => {
      const g = gemini();
      const { w, session, run, selected } = setup(both(), { searched: true, readyFirst: true }, { gemini: g as never });
      await run(6);
      expect([selected(), g.jobs]).toEqual(["2", 0]);
      session.signal({ type: "translate" });
      await run(8);
      expect([selected(), w.mode]).toEqual(["n1", "on"]);
    });

    it("steps back when the viewer chooses the ready one", async () => {
      const { w, session, run, selected } = setup(both(), { searched: true }, { gemini: gemini() as never });
      await run(8);
      w.tracks = w.tracks.map((t) => ({ ...t, selected: t.id === "2" }));
      session.signal({ type: "picked", off: false, ours: false });
      await run(5);
      expect([selected(), w.mode]).toEqual(["2", "off"]);
    });

    it("sends nothing for an Arabic film", async () => {
      const g = gemini();
      const { w, run } = setup(both(), { searched: true }, { gemini: g as never });
      w.audioLang = "ar";
      await run(5);
      expect(g.jobs).toBe(0);
    });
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
  });

  it("takes only a press for a choice, not a track that is selected some other way", async () => {
    const { w, run } = setup([track("1", "eng"), track("2", "fre", { forced: true })]);
    await run(1);
    w.embedded!.events.add(lines, 0, 60);
    await run(2);
    for (const id of [null, "1", "2", "5"]) {
      if (id === "5") w.tracks = [...w.tracks, track("5", "en", { external: true, url: "https://addon.example/5.srt" })];
      w.tracks = w.tracks.map((t) => ({ ...t, selected: t.id === id }));
      await run(2);
      expect([w.mode, isOurTrack(w.tracks.find((t) => t.selected))]).toEqual(["on", true]);
    }
  });

  it("leaves a file added by the viewer alone", async () => {
    for (const tracks of [[track("1", "eng")], []]) {
      const { w, session, run, selected } = setup(tracks, { searched: true });
      await run(2);
      w.held = true; // from the press until the file is loaded
      w.tracks = [...w.tracks, track("5", "", { external: true, externalFilename: "/films/mine.srt", selected: true })];
      await run(2);
      expect([w.mode, selected()]).toEqual(["off", "5"]);
      session.signal({ type: "picked", off: false, ours: false });
      w.held = false;
      await run(3);
      expect([w.mode, selected(), w.log.at(-1)]).toEqual(["off", "5", "auto: skipped (the viewer chose another subtitle)"]);
    }
  });

  it("lets the timing of our own subtitle be edited, and comes back after that", async () => {
    for (const native of [false, true]) {
      const { w, session, run, selected } = setup([track("1", "eng")], {}, { native });
      await run(1);
      w.embedded!.events.add([lines[0]], 0, 4);
      await run(2);
      const ours = selected()!;
      w.held = true;
      w.tracks = [...w.tracks.map((t) => ({ ...t, selected: false })), track("7", "", { external: true, externalFilename: "/tmp/preview.srt", selected: true })];
      w.embedded!.events.add([lines[1]], 0, 60);
      await run(10);
      expect([w.mode, selected(), w.tracks.length]).toEqual(["off", "7", 3]);
      w.held = false;
      session.signal({ type: "hold", id: "x", on: false });
      await run(8);
      expect([w.mode, w.tracks.filter(isOurTrack).length, native || selected() === ours]).toEqual(["on", 1, true]);
      expect(w.written.get(w.tracks.find((t) => t.selected)!.externalFilename!)).toHaveLength(2);
    }
  });

  it("goes back to automatic Arabic after subtitles were turned off", async () => {
    const { w, session, run } = setup([track("1", "eng", { selected: true })], { choice: "off" });
    await run(2);
    expect([w.mode, w.state.choice]).toEqual(["off", "off"]);
    session.signal({ type: "automatic" });
    await run(1);
    w.embedded!.events.add(lines, 0, 60);
    await run(2);
    expect([w.mode, w.state.choice]).toEqual(["on", null]);
    w.tracks = [...w.tracks, track("9", "ar", { external: true, url: "https://x/ar.srt" })];
    await run(1);
    expect(w.tracks.find((t) => t.selected)?.id).toBe("9"); // a ready one is still better
  });

  it("offers no way back when the setting is off", async () => {
    const { w, run } = setup([track("1", "eng")], { auto: false, choice: "off" });
    await run(1);
    expect(w.state.choice).toBeNull();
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

  /** The player opens a file: its list is empty for a moment. */
  const reopen = async ({ w, run }: ReturnType<typeof setup>, tracks: TrackInfo[]) => {
    w.tracks = [];
    w.open = false;
    await run(1);
    w.tracks = tracks;
    w.open = true;
  };

  it("brings Arabic back when the player opens the file again", async () => {
    const world = setup([track("1", "jpn"), track("2", "eng", { selected: true })], { searched: true });
    const { w, run, selected } = world;
    await run(1);
    const feed = w.embedded;
    w.embedded!.events.add(lines, 0, Infinity);
    await run(4);
    expect(w.mode).toBe("on");
    await reopen(world, [track("1", "jpn"), track("2", "eng", { selected: true })]);
    await run(2);
    expect(w.mode).toBe("on");
    expect(w.tracks.filter(isOurTrack)).toHaveLength(1);
    expect(isOurTrack(w.tracks.find((t) => t.id === selected()))).toBe(true);
    expect([w.embedded, w.translated]).toEqual([feed, 2]); // nothing is read or sent twice

    // The two lists can also come as one change.
    w.tracks = [track("1", "jpn"), track("2", "eng", { selected: true })];
    await run(2);
    expect([w.mode, w.tracks.filter(isOurTrack).length]).toEqual(["on", 1]);
  });

  it("keeps the viewer's choice when the player opens the file again", async () => {
    for (const off of [true, false]) {
      const world = setup([track("1", "eng"), track("2", "fre")]);
      const { w, session, run, selected } = world;
      await run(1);
      w.embedded!.events.add(lines, 0, 60);
      await run(2);
      w.tracks = w.tracks.map((t) => ({ ...t, selected: !off && t.id === "2" }));
      session.signal({ type: "picked", off, ours: false });
      await run(1);
      await reopen(world, [track("1", "eng"), track("2", "fre", { selected: !off })]);
      await run(8);
      expect([w.mode, selected(), w.tracks.length]).toEqual(["off", off ? null : "2", 2]);
    }
  });

  it("does not take the subtitles of the film before for its own", async () => {
    const before = [track("1", "eng"), track("2", "ar", { external: true, externalFilename: "C:\\x\\ai-subs\\ep1.srt", selected: true })];
    const world = setup(before);
    const { w, run } = world;
    await run(1);
    await reopen(world, [track("1", "ita", { selected: true }), track("2", "eng")]);
    await run(1);
    expect([w.mode, w.embedded!.index, w.closedFeeds]).toEqual(["pending", 1, 1]);
    w.embedded!.events.add(lines, 0, 60);
    await run(2);
    expect(w.mode).toBe("on");
  });

  it("tries again when the player did not take the subtitle", async () => {
    const { w, run } = setup([track("1", "eng")]);
    w.addFails = true;
    await run(1);
    w.embedded!.events.add(lines, 0, Infinity);
    await run(4);
    expect([w.mode, w.files.length]).toEqual(["pending", 1]);
    w.addFails = false;
    await run(4);
    expect([w.mode, w.tracks.filter(isOurTrack).length]).toEqual(["on", 1]);
  });

  it("leaves a choice alone that is made while the file is written", async () => {
    for (const off of [true, false]) {
      const { w, session, run, selected } = setup([track("1", "eng"), track("2", "fre")]);
      w.writeMs = 700;
      await run(1);
      w.embedded!.events.add(lines, 0, 60);
      await run(0.5);
      expect(w.files).toEqual([]);
      w.tracks = w.tracks.map((t) => ({ ...t, selected: !off && t.id === "2" }));
      session.signal({ type: "picked", off, ours: false });
      await run(3);
      expect([w.mode, selected(), w.tracks.length]).toEqual(["off", off ? null : "2", 2]);
      session.signal({ type: "translate" });
      await run(3);
      expect([w.mode, w.tracks.filter(isOurTrack).length]).toEqual(["on", 1]);
    }
  });

  it("translates a subtitle that comes late to a film without any", async () => {
    const { w, run } = setup([], { searched: true });
    await run(4);
    w.tracks = [track("5", "en", { external: true, url: "https://addon.example/5.srt", selected: true })];
    await run(3);
    expect(w.mode).toBe("on");
    expect(w.log).toEqual(["auto: skipped (no subtitle to translate)", "auto: started (from the downloaded en subtitle)"]);
  });

  it("says in the log once why Arabic started, or did not", async () => {
    const eng = (more: Partial<TrackInfo> = {}) => track("1", "eng", { title: "Some.Film.2020", ...more });
    const cases: [string, TrackInfo[], Partial<SessionStart>, string?][] = [
      ["started (from the built-in en subtitle)", [eng()], {}],
      ["started (asked for by the viewer, from the built-in en subtitle)", [eng()], { auto: false, forced: true }],
      ["started (from the downloaded unnamed subtitle)", [track("1", "https://x/y", { external: true, url: "good" })], { searched: true }],
      ["skipped (the viewer turned subtitles off)", [eng()], { choice: "off" }],
      ["skipped (the viewer chose another subtitle)", [eng()], { choice: "other" }],
      ["skipped (turned off in the settings)", [eng()], { auto: false }],
      ["skipped (Arabic is there: built-in ar subtitle)", [eng(), track("2", "ara")], {}],
      ["skipped (the audio is Arabic)", [eng()], {}, "ar"],
      ["skipped (the subtitles are pictures)", [eng({ codec: "HDMV_PGS_SUBTITLE" })], { searched: true }],
      ["skipped (no subtitle to translate)", [], { searched: true }],
    ];
    for (const [line, tracks, start, audio] of cases) {
      const { w, run } = setup(tracks, start);
      w.audioLang = audio ?? "en";
      await run(6);
      expect(w.log).toEqual([`auto: ${line}`]);
    }
    const { w, session, run } = setup([]);
    await run(2);
    session.close();
    expect(w.log).toEqual(["auto: skipped (closed before a subtitle to translate was found)"]);
  });

  it("shows our translation next to a ready one when the viewer asks for it", async () => {
    const { w, session, run, selected } = setup([track("1", "eng")]);
    await run(1);
    w.embedded!.events.add(lines, 0, 60);
    await run(2);
    const ours = selected()!;
    w.tracks = [...w.tracks, track("9", "ar", { external: true, url: "https://x/ar.srt" })];
    await run(1);
    expect(selected()).toBe("9");
    w.tracks = w.tracks.map((t) => ({ ...t, selected: t.id === ours }));
    session.signal({ type: "picked", off: false, ours: true });
    await run(3);
    expect([w.mode, selected()]).toEqual(["on", ours]);
  });

  it("goes on from what is translated when another subtitle is translated", async () => {
    const { w, session, run } = setup([track("1", "eng"), track("2", "fre")]);
    await run(1);
    w.embedded!.events.add(lines, 0, Infinity);
    await run(3);
    expect(w.translated).toBe(2);
    w.tracks = w.tracks.map((t) => ({ ...t, selected: t.id === "2" }));
    session.signal({ type: "picked", off: false, ours: false });
    await run(1);
    session.signal({ type: "translate" });
    await run(1);
    expect(w.embedded!.index).toBe(1);
    w.embedded!.events.add([...lines, { start: 8, end: 9, text: "Allez." }], 0, Infinity);
    await run(4);
    expect(w.translated).toBe(3);
    expect(w.cues.map((c) => c.text)).toEqual(["ع Hello.", "ع Go.", "ع Allez."]);
  });

  it("has the whole file on screen before it is used elsewhere", async () => {
    for (const native of [false, true]) {
      const { w, session, run, selected } = setup([track("1", "eng")], {}, { native });
      w.writeMs = 100;
      await run(1);
      const many = Array.from({ length: 900 }, (_, i) => ({ start: i * 4, end: i * 4 + 2, text: `Line ${i}.` }));
      w.embedded!.events.add(many, 0, Infinity);
      await run(1);
      let done = false;
      void session.finish(20_000).then(() => (done = true));
      for (let i = 0; i < 60 && !done; i++) await run(0.5);
      expect(done).toBe(true);
      const onScreen = w.tracks.find((t) => t.id === selected())!;
      expect(w.written.get(onScreen.externalFilename!)).toHaveLength(900);
    }
  });
});
