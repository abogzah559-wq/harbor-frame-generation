import { expect, it, vi } from "vitest";
import type { IptvPlaylist } from "./iptv/types";
import { titleKey } from "./title-key";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});
const { watchTitleKey } = await import("./playback-history");
const { buildVodLibrary } = await import("./iptv/vod");

it("tells Arabic titles apart, and still sees the same title in two spellings", () => {
  expect(titleKey("باب الحارة 2")).not.toBe(titleKey("رأس الغول 2"));
  expect(titleKey("Spider-Man: Homecoming")).toBe(titleKey("spider man homecoming"));
  expect(titleKey("مُسَلسَل")).toBe(titleKey("مسلسل"));
  expect(watchTitleKey("الهيبة (2017)")).toBe(watchTitleKey("الهيبة"));
  expect(watchTitleKey("الهيبة 2")).not.toBe(watchTitleKey("الكبير 2"));
});

it("keeps every Arabic film and series of a playlist", () => {
  const channel = (name: string, url: string) => ({ id: url, name, url, logo: null, group: null, attrs: {} });
  const playlist = {
    id: "p", name: "قائمتي",
    channels: [
      channel("الممر", "http://x.test/movie/u/p/1.mkv"), channel("كيرة والجن", "http://x.test/movie/u/p/2.mkv"),
      channel("الهيبة S01 E01", "http://x.test/series/u/p/3.mkv"), channel("الهيبة S01 E02", "http://x.test/series/u/p/4.mkv"),
      channel("باب الحارة S01 E01", "http://x.test/series/u/p/5.mkv"), channel("Band of Brothers S01 E01", "http://x.test/series/u/p/6.mkv"),
    ],
  } as unknown as IptvPlaylist;
  const { movies, series } = buildVodLibrary([playlist], new Map());
  expect(movies.map((m) => m.title).sort()).toEqual(["الممر", "كيرة والجن"].sort());
  expect(series.map((s) => [s.id, s.episodes.length]).sort()).toEqual(
    [["vod:series:p:band-of-brothers", 1], ["vod:series:p:الهيبة", 2], ["vod:series:p:باب-الحارة", 1]].sort(),
  );
});
