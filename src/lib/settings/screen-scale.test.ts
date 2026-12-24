import { expect, test } from "vitest";
import { screenScale } from "./screen-scale";

test("the interface grows with the screen", () => {
  expect(screenScale(1366, 768)).toBe(1);
  expect(screenScale(1536, 864)).toBe(1); // 1080p laptop at 125 %
  expect(screenScale(1920, 1080)).toBe(1.1);
  expect(screenScale(2560, 1440)).toBe(1.45);
  expect(screenScale(3440, 1440)).toBe(1.45);
  expect(screenScale(3840, 2160)).toBe(1.6);
});

test("without a screen it stays as drawn", () => {
  expect(screenScale(0, 0)).toBe(1);
});
