import { expect, it } from "vitest";
import { letterboxdName } from "./reviews";

it("finds the user name in what was typed", () => {
  for (const typed of ["viewer", " viewer ", "@viewer", "letterboxd.com/viewer", "https://letterboxd.com/viewer/", "https://www.letterboxd.com/viewer/watchlist/?x=1"]) {
    expect(letterboxdName(typed)).toBe("viewer");
  }
  expect(letterboxdName("  ")).toBe("");
  for (const typed of ["https:", "https://", "https://letterboxd.com/", "letterboxd.com", "two names"]) expect(letterboxdName(typed)).toBeNull();
});
