import { describe, expect, it, vi } from "vitest";
import { embeddedFeed, type LinesMessage } from "./embedded";

function setup() {
  let send: (m: LinesMessage) => void = () => {};
  const started: [string, number, number][] = [];
  const reader = {
    start: vi.fn(async (id: string, from: number, until: number) => void started.push([id, from, until])),
    stop: vi.fn(),
    onLines: (cb: (m: LinesMessage) => void) => ((send = cb), () => (send = () => {})),
  };
  const events = { add: vi.fn(), failed: vi.fn() };
  let now = 0;
  const feed = embeddedFeed(reader, events, () => now);
  const msg = (m: Partial<LinesMessage>) => send({ id: started.at(-1)![0], cues: [], upTo: null, done: null, error: null, ...m });
  return { feed, reader, events, started, msg, later: (ms: number) => (now += ms) };
}

describe("reading a built-in subtitle", () => {
  it("starts just before the viewer and continues where it ended", () => {
    const { feed, started, msg, events } = setup();
    feed.follow(300, []);
    expect(started.map((s) => s.slice(1))).toEqual([[290, 1200]]);
    msg({ cues: [{ start: 291, end: 292, text: "a" }], upTo: 291 });
    expect(events.add).toHaveBeenLastCalledWith([{ start: 291, end: 292, text: "a" }], 290, 291);
    feed.follow(301, [[290, 291]]);
    expect(started).toHaveLength(1);
    msg({ done: "limit" });
    expect(events.add).toHaveBeenLastCalledWith([], 290, 1200);
    feed.follow(310, [[290, 1200]]);
    expect(started).toHaveLength(1);
    feed.follow(700, [[290, 1200]]);
    expect(started.at(-1)!.slice(1)).toEqual([1200, 1600]);
    msg({ done: "eof" });
    expect(events.add).toHaveBeenLastCalledWith([], 1200, Infinity);
  });

  it("follows a seek with one new read", () => {
    const { feed, reader, started } = setup();
    feed.follow(0, []);
    feed.follow(1000, []);
    expect(reader.stop).toHaveBeenCalledWith(started[0][0]);
    expect(started.at(-1)!.slice(1)).toEqual([990, 1900]);
    feed.stop();
    expect(reader.stop).toHaveBeenCalledWith(started[1][0]);
    feed.follow(0, []);
    expect(started).toHaveLength(2);
  });

  it("gives up when nothing can be read, and retries later when it worked before", () => {
    const a = setup();
    a.feed.follow(0, []);
    a.msg({ error: "no such stream" });
    expect(a.events.failed).toHaveBeenCalledWith("no such stream");

    const b = setup();
    b.feed.follow(0, []);
    b.msg({ upTo: 100 });
    b.msg({ error: "cut" });
    b.feed.follow(1, [[0, 100]]);
    expect(b.started).toHaveLength(1);
    b.later(3_000);
    b.feed.follow(1, [[0, 100]]);
    expect(b.started.at(-1)!.slice(1)).toEqual([100, 901]);
    expect(b.events.failed).not.toHaveBeenCalled();
  });
});
