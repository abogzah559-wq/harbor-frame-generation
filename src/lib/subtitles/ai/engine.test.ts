import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArabicEngine, type ArabicCue, type EngineStatus, type Feed, type Saved } from "./engine";
import { GeminiError, type Gemini, type GeminiJob } from "./gemini";
import { createGoogle } from "./google";
import type { RawCue } from "./lines";
import { lineAt } from "./live";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A 24-minute episode with a line every four seconds. */
const episode = (n = 360): RawCue[] => Array.from({ length: n }, (_, i) => ({ start: i * 4, end: i * 4 + 3, text: `Line number ${i}.` }));

function setup(opts: { gemini?: (job: GeminiJob) => Promise<(string | null)[]>; google?: "ok" | "down"; saved?: Saved | null } = {}) {
  const w = {
    pos: 0,
    playing: true,
    google: opts.google ?? "ok",
    cues: [] as ArabicCue[],
    status: null as EngineStatus | null,
    saved: null as Saved | null,
    googleLines: 0,
    jobs: [] as GeminiJob[],
  };
  const google = createGoogle(async (_u, form) => {
    if (w.google === "down") return { status: 429, body: "" };
    const q = new URLSearchParams(form).getAll("q");
    w.googleLines += q.length;
    await new Promise((r) => setTimeout(r, 300));
    return { status: 200, body: JSON.stringify(q.map((t) => [`قوقل ${t.match(/\d+/)?.[0]}`, "en"])) };
  });
  const gemini: Gemini | null = opts.gemini
    ? {
        single: async () => null,
        translate: async (job) => {
          w.jobs.push(job);
          await new Promise((r) => setTimeout(r, 4000));
          const lines = await opts.gemini!(job);
          return { lines, names: [["Tom", "توم"]], model: "m", usage: { input: 50, output: 50, thinking: 0, total: 100, requests: 1 } };
        },
      }
    : null;
  const engine = new ArabicEngine(
    {
      now: Date.now,
      position: () => w.pos,
      playing: () => w.playing,
      google,
      gemini,
      publish: (c) => (w.cues = c),
      status: (s) => (w.status = s),
      save: (s) => (w.saved = s),
      log: () => {},
    },
    "T",
    opts.saved ?? null,
  );
  const run = async (sec: number, move = true) => {
    for (let i = 0; i < sec * 2; i++) {
      if (move && w.playing) w.pos += 0.5;
      engine.tick();
      await vi.advanceTimersByTimeAsync(500);
    }
  };
  const shown = (sec: number) => lineAt(w.cues, sec).text;
  return { w, engine, run, shown };
}

const good = async (job: GeminiJob) => job.lines.map((l) => `جمناي ${l.match(/\d+/)![0]}`);

describe("engine", () => {
  it("shows Google at once and Gemini a little later", async () => {
    const { engine, run, shown, w } = setup({ gemini: good });
    engine.add(episode(), 0, Infinity);
    await run(1);
    expect(shown(5)).toBe("قوقل 1");
    await run(5);
    expect(shown(9)).toBe("جمناي 2");
    expect(w.googleLines).toBe(15);
    expect(w.jobs).toHaveLength(1);
    expect(w.jobs[0].lines).toHaveLength(90);
    expect(w.status).toMatchObject({ phase: "ready", engine: "gemini", problem: null });
  });

  it("keeps five minutes ready with one request per six minutes", async () => {
    const { engine, run, shown, w } = setup({ gemini: good });
    engine.add(episode(), 0, Infinity);
    await run(30);
    expect(w.jobs).toHaveLength(1);
    await run(60);
    expect(w.jobs).toHaveLength(2);
    expect(w.jobs[1].lines[0]).toBe("Line number 90.");
    expect(w.jobs[1].before).toEqual(["جمناي 87", "جمناي 88", "جمناي 89"]);
    expect([...w.jobs[1].names]).toEqual([["Tom", "توم"]]);
    for (let t = 0; t < 22; t++) {
      await run(60);
      expect(shown(w.pos + 200 < 1439 ? Math.floor((w.pos + 200) / 4) * 4 + 1 : 1)).toMatch(/^جمناي/);
    }
    expect(w.jobs).toHaveLength(4);
    expect(new Set(w.jobs.flatMap((j) => j.lines)).size).toBe(360);
    expect(w.jobs.flatMap((j) => j.lines)).toHaveLength(360);
    expect(w.googleLines).toBe(15);
  });

  it("starts again from a new position after a seek", async () => {
    const { engine, run, shown, w } = setup({ gemini: good });
    engine.add(episode(), 0, Infinity);
    await run(10);
    w.pos = 1000;
    await run(1);
    expect(shown(1005)).toBe("قوقل 251");
    await run(6);
    expect(w.jobs).toHaveLength(2);
    expect(w.jobs[1].lines[0]).toBe("Line number 250.");
    expect(shown(1005)).toBe("جمناي 251");
  });

  it("sends nothing after two minutes of pause, and goes on afterwards", async () => {
    const { engine, run, w } = setup({ gemini: good });
    const feed: Feed = { follow: vi.fn(), pause: vi.fn(), stop: vi.fn() };
    engine.feed = feed;
    engine.add(episode(), 0, Infinity);
    await run(10);
    w.playing = false;
    await run(125);
    expect(feed.pause).toHaveBeenCalled();
    w.pos = 900; // moved while paused
    const before = [w.jobs.length, w.googleLines, vi.mocked(feed.follow).mock.calls.length];
    await run(60);
    expect([w.jobs.length, w.googleLines, vi.mocked(feed.follow).mock.calls.length]).toEqual(before);
    w.playing = true;
    await run(6);
    expect(w.jobs.length).toBe(before[0] + 1);
  });

  it("sends nothing more once it is turned off, not even what waited for its turn", async () => {
    const { engine, run, shown, w } = setup();
    engine.add(episode(200).map((c) => ({ ...c, text: `${c.text} ${"long ".repeat(60)}` })), 0, Infinity);
    engine.tick();
    engine.setActive(false);
    const sent = w.googleLines;
    expect(sent).toBeGreaterThan(0);
    await run(10);
    expect(w.googleLines).toBe(sent);
    engine.setActive(true);
    await run(10);
    expect(shown(101)).toBe("قوقل 25");
  });

  it("works without a key, on Google alone", async () => {
    const { engine, run, shown, w } = setup();
    engine.add(episode(), 0, Infinity);
    await run(3);
    expect(shown(301)).toBe("قوقل 75");
    expect(w.googleLines).toBe(90);
    expect(w.status).toMatchObject({ phase: "ready", engine: "google", problem: null });
  });

  for (const [problem, retry] of [["quota", 30_000], ["bad-key", 0]] as const) {
    it(`continues with Google on ${problem}`, async () => {
      let fail = true;
      const { engine, run, shown, w } = setup({
        gemini: async (job) => {
          if (fail) throw new GeminiError(problem, "no", retry);
          return good(job);
        },
      });
      engine.add(episode(), 0, Infinity);
      await run(8);
      expect(w.status).toMatchObject({ engine: "google", problem, phase: "ready" });
      expect(shown(301)).toBe("قوقل 75");
      fail = false;
      await run(40);
      expect(w.jobs).toHaveLength(problem === "quota" ? 2 : 1);
      expect(shown(301)).toBe(problem === "quota" ? "جمناي 75" : "قوقل 75");
      expect(w.status?.problem).toBe(problem === "quota" ? null : "bad-key");
    });
  }

  it("uses Gemini for the first lines when Google refuses", async () => {
    const { engine, run, shown, w } = setup({ gemini: good, google: "down" });
    engine.geminiAllowed = false;
    engine.add(episode(), 0, Infinity);
    await run(6);
    expect(shown(9)).toBe("جمناي 2");
    expect(w.jobs).toHaveLength(1);
  });

  it("never shows the original when nothing answers", async () => {
    const { engine, run, w } = setup({ google: "down" });
    engine.add(episode(), 0, Infinity);
    await run(20);
    expect(w.cues).toEqual([]);
    expect(w.status).toMatchObject({ phase: "waiting", problem: "google-busy" });
    w.google = "ok";
    await run(20);
    expect(w.cues.length).toBeGreaterThan(50);
  });

  it("asks twice for lines Gemini leaves out, then keeps Google's", async () => {
    const { engine, run, shown, w } = setup({
      gemini: async (job) => (await good(job)).map((l, i) => (job.lines[i] === "Line number 3." ? null : job.lines[i] === "Line number 4." ? "Line four" : l)),
    });
    engine.add(episode(20), 0, Infinity);
    await run(40, false);
    expect(w.jobs.map((j) => j.lines.length)).toEqual([20, 2]);
    expect([shown(13), shown(17), shown(21)]).toEqual(["قوقل 3", "قوقل 4", "جمناي 5"]);
  });

  it("takes a saved episode from any subtitle with the same lines, for free", async () => {
    const first = setup({ gemini: good });
    first.engine.add(episode(80), 0, Infinity);
    await first.run(10);
    expect(first.w.saved?.usage.total).toBe(100);
    // another release: other times, formatting and one more line
    const other = episode(80).map((c) => ({ ...c, start: c.start + 11, end: c.end + 11, text: `<i>${c.text}</i>` }));
    const second = setup({ gemini: good, saved: JSON.parse(JSON.stringify(first.w.saved)) });
    second.engine.add(other, 0, Infinity);
    expect(second.shown(16)).toBe("جمناي 1");
    await second.run(10);
    expect(second.w.jobs).toHaveLength(0);
    expect(second.w.googleLines).toBe(0);
    expect(second.w.status?.usage.total).toBe(100);
  });

  it("sends each text once and merges a line cut into pieces", async () => {
    const { engine, run, w } = setup({ gemini: good });
    engine.add(
      [
        { start: 1, end: 2, text: "Go 1" },
        { start: 2, end: 3, text: "Go 1" },
        { start: 3, end: 4, text: "♪ music 9 ♪" },
        { start: 8, end: 9, text: "Go 1" },
        { start: 9, end: 10, text: "Go 2" },
      ],
      0,
      Infinity,
    );
    await run(6, false);
    expect(w.jobs[0].lines).toEqual(["Go 1", "Go 2"]);
    expect(w.cues.map((c) => [c.start, c.end])).toEqual([[1, 3], [8, 9], [9, 10]]);
  });

  it("sends what it has when the file is read slowly", async () => {
    const { engine, run, w } = setup({ gemini: good });
    engine.add(episode(5), 0, 20);
    await run(4, false);
    expect(w.jobs).toHaveLength(0);
    expect(w.googleLines).toBe(5);
    await run(12, false);
    expect(w.jobs).toHaveLength(1);
  });

  it("finishes the whole file when it is needed at once", async () => {
    const { engine, w } = setup();
    engine.add(episode(), 0, Infinity);
    const done = engine.finishAll(30_000);
    await vi.advanceTimersByTimeAsync(10_000);
    await done;
    expect(w.cues).toHaveLength(360);
  });
});
