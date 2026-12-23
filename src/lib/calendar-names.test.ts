import { expect, it, vi } from "vitest";
import type { CalendarItem } from "./calendar";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

it("an episode or a premiere in the calendar opens its series", async () => {
  const { calendarToMeta } = await import("@/views/calendar/utils");
  const item = (over: Partial<CalendarItem>): CalendarItem => ({
    id: "tt1:1:4", type: "tv", name: "Breaking Bad م1 ح4: Cancer Man", show: "Breaking Bad", season: 1, episode: 4,
    poster: null, background: null, releaseDate: "2026-12-23", isAnime: false, overview: "", voteAverage: 0, ...over,
  });
  expect(calendarToMeta(item({}))).toMatchObject({ id: "tt1", type: "series", name: "Breaking Bad" });
  expect(calendarToMeta(item({ id: "tt1:premiere", name: "Breaking Bad (العرض الأول)", season: undefined, episode: undefined }))).toMatchObject({ id: "tt1", name: "Breaking Bad" });
  expect(calendarToMeta(item({ id: "tt2", type: "movie", name: "Heat", show: undefined }))).toMatchObject({ id: "tt2", type: "movie", name: "Heat" });
});
