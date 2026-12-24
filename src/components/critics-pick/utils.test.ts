import { expect, it } from "vitest";
import { excerptReview } from "./utils";

it("a review is cut where a sentence ends, never with dots", () => {
  const sentence = (n: number, end = ".") => "x".repeat(n - 1) + end;
  expect(excerptReview(` ${sentence(320)} `)).toBe(sentence(320));
  for (const end of [".", "!", "؟"]) expect(excerptReview(`${sentence(200, end)} ${sentence(300)}`)).toBe(sentence(200, end));
  expect(excerptReview(`${sentence(40)} ${sentence(500)}`)).not.toMatch(/(\.\.\.|…)$/);
});
