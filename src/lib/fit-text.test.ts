import { describe, expect, it } from "vitest";
import { nextSize } from "./fit-text";

describe("the next size to try", () => {
  it("jumps to the size that fits", () => {
    expect(nextSize(1, 1.25, 0.5)).toBe(0.8);
  });
  it("always gets smaller, and never below the least", () => {
    expect(nextSize(1, 1.0011, 0.5)).toBeLessThan(1);
    expect(nextSize(0.8, 3, 0.7)).toBe(0.7);
  });
});
