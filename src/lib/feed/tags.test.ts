import { expect, it } from "vitest";
import { genresOf } from "./tags";

it("English genre names find their numbers, a series' under TMDB's joined names", () => {
  const genres = ["Action", "Sci-Fi", "Drama", "Biography"];
  expect(genresOf("tv", { genres }).map((g) => g.id)).toEqual([10759, 10765, 18, undefined]);
  expect(genresOf("movie", { genres }).map((g) => g.id)).toEqual([28, 878, 18, undefined]);
});
