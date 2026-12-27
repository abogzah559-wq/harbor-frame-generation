import { describe, expect, it } from "vitest";
import { summary } from "./scroll-log";

describe("the line for one scroll", () => {
  const frames = (n: number, ms: number) => Array.from({ length: n }, () => ms);
  it("names the screen's refresh rate and the frames that came late", () => {
    const line = summary([...frames(196, 4.17), 8.3, 8.3, 12.5, 25], [], 4.17);
    expect(line).toContain("200 frames at 240 Hz (4.2 ms each)");
    expect(line).toContain("median 4.2, p95 4.2, p99 12.5, longest 25.0 ms");
    expect(line).toContain("late 4 (2.0%)");
    expect(line).toContain("never busy over 50 ms");
  });
  it("judges a scroll that never reached the rate of the screen by that rate", () => {
    expect(summary(frames(50, 16.7), [80, 61], 4.17)).toContain("late 50 (100.0%); page busy over 50 ms: 2, longest 80 ms");
  });
});
