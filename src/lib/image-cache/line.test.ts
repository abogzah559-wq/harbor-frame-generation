import { expect, it, vi } from "vitest";
import { LATER, line, NEVER, NotWanted, NOW, SHARP, SOON } from "./line";

const settle = () => new Promise((r) => setTimeout(r));
function jobs() {
  const started: string[] = [];
  const end = new Map<string, (ok: boolean) => void>();
  const job = (name: string) => () =>
    new Promise<string>((yes, no) => {
      started.push(name);
      end.set(name, (ok) => (ok ? yes(name) : no(new Error(name))));
    });
  return { started, job, end: async (name: string, ok = true) => (end.get(name)!(ok), settle()) };
}

it("runs a few at a time, what is wanted now first, and goes on after a failure", async () => {
  const { started, job, end } = jobs();
  const { run } = line(2);
  const all = Promise.allSettled([run(job("a"), () => SOON), run(job("b"), () => SOON), run(job("c"), () => SOON), run(job("d"), () => NOW)]);
  await settle();
  expect(started).toEqual(["a", "b"]);
  await end("a", false);
  expect(started).toEqual(["a", "b", "d"]);
  await end("b");
  expect(started).toEqual(["a", "b", "d", "c"]);
  await end("c");
  await end("d");
  expect((await all).map((r) => r.status)).toEqual(["rejected", "fulfilled", "fulfilled", "fulfilled"]);
});

it("goes by what is on the screen when a place is free, not when it was asked for", async () => {
  const { started, job, end } = jobs();
  const { run } = line(1);
  const rank = { a: NOW, b: NOW, c: SOON, d: LATER } as Record<string, number>;
  const all = Promise.allSettled(Object.keys(rank).map((n) => run(job(n), () => rank[n])));
  await settle();
  // The page was scrolled: b went out of sight, d came in, c is gone from the page.
  Object.assign(rank, { b: SOON, c: NEVER, d: NOW });
  await end("a");
  await end("d");
  await end("b");
  expect(started).toEqual(["a", "d", "b"]);
  const results = await all;
  expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled", "rejected", "fulfilled"]);
  expect((results[2] as PromiseRejectedResult).reason).toBeInstanceOf(NotWanted);
});

it("keeps places for what is on the screen, and takes a second look when told", async () => {
  const { started, job, end } = jobs();
  const { run, look } = line(3, 1);
  let near = SOON;
  void run(job("a"), () => SOON);
  void run(job("b"), () => SOON);
  void run(job("c"), () => near);
  await settle();
  expect(started).toEqual(["a", "b"]);
  void run(job("d"), () => NOW);
  await settle();
  expect(started).toEqual(["a", "b", "d"]);
  await end("d");
  expect(started).toEqual(["a", "b", "d"]);
  near = NOW;
  look();
  await settle();
  expect(started).toEqual(["a", "b", "d", "c"]);
});

it("gives up what nobody waits for any more, on a slow line only", async () => {
  for (const slow of [true, false]) {
    let there = true;
    const stopped: string[] = [];
    const { run } = line(1, 0, () => slow);
    const first = run((stop) => new Promise<string>((yes, no) => {
      stop.addEventListener("abort", () => (stopped.push("a"), no(stop.reason)));
      setTimeout(() => yes("a"), 20);
    }), () => (there ? NOW : NEVER)).catch((e) => e);
    await settle();
    there = false;
    expect(await run(async () => "b", () => NOW)).toBe("b");
    expect(stopped).toEqual(slow ? ["a"] : []);
    if (slow) expect(await first).toBeInstanceOf(NotWanted);
    else expect(await first).toBe("a");
  }
});

it("says when nothing on the screen is waited for", async () => {
  const { job, end } = jobs();
  const { run, quiet } = line(1);
  const said: string[] = [];
  void run(job("cover"), () => NOW);
  void run(job("sharp"), () => SHARP);
  void run(job("next row"), () => SOON);
  void quiet(SOON).then(() => said.push("quiet"));
  await settle();
  await end("cover");
  expect(said).toEqual([]);
  await end("sharp");
  expect(said).toEqual(["quiet"]);
  await end("next row");
});

it("gives a slow line to the first look alone, and the sharp ones after it", async () => {
  const { run } = line(6, 0, () => true);
  const log: string[] = [];
  const ends: Array<() => void> = [];
  const job = (name: string, rank: number) =>
    void run(() => {
      log.push(name);
      return new Promise<void>((go) => ends.push(go));
    }, () => rank);
  job("small 1", NOW);
  job("sharp 1", SHARP);
  job("small 2", NOW);
  await settle();
  expect(log).toEqual(["small 1", "small 2"]);
  ends[0]();
  await settle();
  expect(log).toHaveLength(2);
  ends[1]();
  await settle();
  expect(log).toEqual(["small 1", "small 2", "sharp 1"]);
});

it("asks for more while everything keeps us waiting, and nobody has the line alone then", async () => {
  let rests = false;
  const { run, look } = line(4, 1, () => true, () => rests);
  const log: string[] = [];
  const job = (name: string, rank: number) =>
    void run(() => {
      log.push(name);
      return new Promise<void>(() => {});
    }, () => rank);
  job("shown", NOW);
  for (let i = 0; i < 12; i++) job(`near ${i}`, SOON);
  await settle();
  expect(log).toEqual(["shown"]);
  rests = true;
  look();
  await settle();
  expect(log).toHaveLength(11); // three times four, one of them kept
});

it("looks again by itself while something waits", async () => {
  vi.useFakeTimers();
  let rests = false;
  const { run } = line(1, 0, () => true, () => rests);
  const log: string[] = [];
  const job = (name: string) => void run(() => (log.push(name), new Promise<void>(() => {})), () => NOW);
  job("a");
  job("b");
  await vi.advanceTimersByTimeAsync(300);
  expect(log).toEqual(["a"]);
  rests = true;
  await vi.advanceTimersByTimeAsync(300);
  expect(log).toEqual(["a", "b"]);
  expect(vi.getTimerCount()).toBe(0);
  vi.useRealTimers();
});

it("has the page that is not shown wait for the one that is, and goes on with it after", async () => {
  const { run } = line(1, 0, () => true);
  const tries: string[] = [];
  const hidden = (): Promise<string> =>
    run((stop) => new Promise<string>((yes, no) => {
      tries.push("hidden");
      stop.addEventListener("abort", () => no(stop.reason));
      setTimeout(() => yes("hidden"), 20);
    }), () => LATER).catch((e) => (e instanceof NotWanted ? hidden() : Promise.reject(e)));
  const first = hidden();
  await settle();
  expect(await run(async () => "shown", () => NOW)).toBe("shown");
  expect(await first).toBe("hidden");
  expect(tries).toHaveLength(2);
});
