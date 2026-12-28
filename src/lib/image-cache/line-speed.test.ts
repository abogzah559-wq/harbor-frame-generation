import { beforeEach, expect, it, vi } from "vitest";
import { arrived, arrives, asks, forgetLine, resting, slowLine } from "./line-speed";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
beforeEach(() => {
  kept.clear();
  forgetLine();
});

/** `count` pictures of `kb` at the same time, that take `ms` together. */
function pictures(count: number, kb: number, ms: number) {
  const all = Array.from({ length: count }, () => arrives(1000));
  all.forEach((a) => a.got(kb * 1024));
  all.forEach((a) => a.over(1000 + ms));
}

it("is slow until it is known", () => {
  expect(slowLine()).toBe(true);
  pictures(1, 40, 2); // too little to go by
  expect(slowLine()).toBe(true);
  pictures(4, 100, 100); // 4 MB/s
  expect(slowLine()).toBe(false);
  forgetLine();
  expect(slowLine()).toBe(false); // the next start knows it
});

it("counts pictures that share the line together", () => {
  pictures(8, 100, 3200); // 250 KB/s: 2 Mbps
  expect(slowLine()).toBe(true);
  expect(Number(kept.get("harbor.line-speed.v1"))).toBeCloseTo(256, -1);
});

it("does not count one that was given up twice", () => {
  const one = arrives(0);
  one.got(200 * 1024);
  one.over(100);
  one.over(9000);
  expect(slowLine()).toBe(false);
});

it("takes three small pictures that were whole as soon as they began for a line that is not slow", () => {
  pictures(1, 2, 0.2);
  pictures(1, 2, 0.2);
  expect(slowLine()).toBe(true);
  pictures(1, 2, 0.2);
  expect(slowLine()).toBe(false);
  forgetLine();
  expect(slowLine()).toBe(false); // the next start knows that too
  pictures(1, 2, 0.2);
  expect(slowLine()).toBe(false);
  pictures(1, 8, 32); // but the next one took its time
  expect(slowLine()).toBe(true);
  forgetLine();
  expect(slowLine()).toBe(true);
});

it("sees that also while others are on their way that cannot be seen coming", () => {
  asks(false, 900);
  pictures(1, 2, 0.2);
  pictures(1, 2, 0.2);
  pictures(1, 2, 0.2);
  expect(slowLine()).toBe(false);
});

it("measures the line also where all pictures come in one piece", () => {
  // Four at a time, 100 KB each, on a line of 400 KB/s: they are here one after another.
  [260, 510, 760, 1000].forEach((at) => arrived(100 * 1024, at - 10, at));
  expect(slowLine()).toBe(true);
  expect(Number(kept.get("harbor.line-speed.v1"))).toBeGreaterThan(300);
  forgetLine();
  kept.clear();
  [30, 55, 80, 105].forEach((at) => arrived(100 * 1024, at - 10, at)); // 4 MB/s
  expect(slowLine()).toBe(false);
});

it("knows a slow line and a fast one when pictures share it, also those that come in one piece", () => {
  // Eight at a time: all, some and none of them in one piece.
  for (const [perMs, slow] of [[150, true], [300, true], [500, true], [3000, false]] as const)
    for (const share of [0, 0.3, 0.6, 1])
      for (let seed = 1; seed <= 8; seed++) {
        kept.clear();
        forgetLine();
        let at = seed * 7919;
        const next = () => (at = (at * 1664525 + 1013904223) >>> 0) / 2 ** 32;
        const waiting = Array.from({ length: 48 }, () => ({ size: (25 + next() * 90) * 1024, whole: next() < share }));
        type Coming = (typeof waiting)[number] & { left: number; head: number; end: (now: number) => void; seen?: ReturnType<typeof arrives> };
        let coming: Coming[] = [];
        for (let now = 1; waiting.length + coming.length > 0; now++) {
          while (coming.length < 8 && waiting.length > 0) {
            const one = waiting.shift()!;
            coming.push({ ...one, left: one.size, head: now + 100 + next() * 150, end: asks(!one.whole, now) });
          }
          const on = coming.filter((c) => c.head <= now);
          for (const c of on) {
            if (!c.whole) (c.seen ??= arrives(now)).got(perMs / on.length);
            c.left -= perMs / on.length;
            if (c.left > 0) continue;
            if (c.whole) arrived(c.size, Math.floor(now - c.head), now);
            else c.seen!.over(now);
            c.end(now);
          }
          coming = coming.filter((c) => c.left > 0);
        }
        expect(slowLine(), `${perMs} bytes a millisecond, ${share} in one piece, ${seed}`).toBe(slow);
      }
});

it("counts the time of those that come together once", () => {
  const seen = arrives(0);
  seen.got(100 * 1024);
  arrived(100 * 1024, 380, 390);
  seen.over(400);
  expect(Number(kept.get("harbor.line-speed.v1"))).toBeCloseTo(512, -1);
});

it("rests when nothing has come for a while, and not while there is nothing to come", () => {
  expect(resting(9000)).toBe(false);
  const over = asks(true, 1000);
  asks(true, 1300);
  expect(resting(1350)).toBe(false);
  expect(resting(1450)).toBe(true);
  over(1500);
  expect(resting(1800)).toBe(false);
  expect(resting(1950)).toBe(true);
});

it("does not take a picture it cannot see coming for one that keeps us waiting, on a slow line", () => {
  pictures(8, 100, 3200);
  const over = asks(false, 5000);
  expect(resting(6500)).toBe(false);
  // It is silent, and holds nobody up for as long as the host likes.
  expect(resting(9000)).toBe(true);
  over(9000);
  asks(true, 9000);
  expect(resting(9500)).toBe(true);
});
