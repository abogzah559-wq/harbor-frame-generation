import { describe, expect, it } from "vitest";
import { leastSize, nextSize } from "./fit-text";

describe("the next size to try", () => {
  it("jumps to the size that fits", () => {
    expect(nextSize(1, 1.25, 0.5)).toBe(0.8);
  });
  it("always gets smaller, and never below the least", () => {
    expect(nextSize(1, 1.0011, 0.5)).toBeLessThan(1);
    expect(nextSize(0.8, 3, 0.7)).toBe(0.7);
  });
});

describe("the smallest size of a name", () => {
  it("is a share of its own size", () => {
    expect(leastSize(30, 0.78)).toBe(0.78);
  });
  it("can still be read, whatever that share is", () => {
    expect(leastSize(15, 0.5) * 15).toBe(12);
    expect(leastSize(12, 0.78)).toBe(1);
    expect(leastSize(11, 0.78)).toBe(1);
  });
});
