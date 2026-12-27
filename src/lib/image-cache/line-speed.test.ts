import { beforeEach, expect, it, vi } from "vitest";
import { arrives, forgetLine, slowLine } from "./line-speed";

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
