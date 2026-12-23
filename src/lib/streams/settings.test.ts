import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Addon } from "@/lib/addons";
import type { Meta } from "@/lib/cinemeta";
import type { Settings } from "@/lib/settings";
import type { CustomStreamFilter } from "./custom-filters";

// What the source settings do to the same nine sources, from the settings
// object to the finished list. In the app the last step runs in Rust
// (harbor-core), which takes the same options.

const hash = (n: number) => String(n).repeat(40);
const torrent = (n: number, name: string, seeders: number, gb: number) => ({
  name: "Torrentio",
  title: `${name}\n👤 ${seeders} 💾 ${gb} GB ⚙️ RARBG`,
  infoHash: hash(n),
  fileIdx: 0,
});
const SOURCES = [
  torrent(1, "Northern.Light.2019.720p.WEB.x264-GRP", 75, 1.6),
  torrent(2, "Northern.Light.2019.2160p.BluRay.REMUX.DV.HDR.HEVC.TrueHD.Atmos.7.1-GRP", 120, 62),
  torrent(3, "Northern.Light.2019.1080p.BluRay.x264.DTS-GRP", 320, 9.1),
  torrent(4, "Northern.Light.2019.1080p.WEB-DL.FRENCH.x265-GRP", 48, 2.6),
  torrent(5, "Northern.Light.2019.1080p.WEB-DL.ARABIC.x265-GRP", 48, 2.6),
  torrent(6, "Quite.Another.Story.2019.1080p.WEB-DL.x264-GRP", 90, 3),
];

const film = { id: "tt7001001", type: "movie", name: "Northern Light", releaseInfo: "2019", releaseDate: "2019-03-01", runtime: "120 min" } as unknown as Meta;
const addon = (id: string) =>
  ({ transportUrl: `https://${id}.example/manifest.json`, manifest: { id, name: id, version: "1", resources: ["stream"], types: ["movie"], idPrefixes: ["tt"] } }) as unknown as Addon;

let DEFAULT: Settings;
let list: (change?: Partial<Settings>, addons?: Addon[], meta?: Meta) => Promise<string[]>;

beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("window", { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
  vi.stubGlobal("fetch", async (url: string) => ({ ok: true, status: 200, json: async () => ({ streams: String(url).includes("/stream/") ? SOURCES : [] }) }));
  ({ DEFAULT } = await import("@/lib/settings/defaults"));
  const { runPipeline } = await import("./pipeline");
  const { buildEpisodePipelineInput } = await import("./episode-pipeline-input");
  list = async (change = {}, addons = [addon("one")], meta = film) => {
    const settings = { ...DEFAULT, preferredLanguages: [], ...change };
    const input = buildEpisodePipelineInput({
      meta,
      episode: undefined,
      imdbId: film.id,
      streamIds: [film.id],
      addons,
      debrids: [],
      settings,
      strictMode: settings.streamFilterLevel === "strict",
      filterDisabled: settings.streamFilterLevel === "off",
    });
    const { picker } = await runPipeline(input, new AbortController().signal);
    return picker.all.map((s) => s.infoHash![0]);
  };
});
afterEach(() => vi.unstubAllGlobals());

describe("the source settings", () => {
  it("streamSort: the best first, or the order the addon sent", async () => {
    const best = await list({ streamSort: "harbor" as Settings["streamSort"] });
    const sent = await list({ streamSort: "addon" as Settings["streamSort"] });
    expect(sent).toEqual([...sent].sort());
    expect(best).not.toEqual(sent);
    expect(best.indexOf("2")).toBeLessThan(best.indexOf("1")); // the 4K remux before the 720p
    expect([...best].sort()).toEqual(sent); // the same sources
  });

  it("streamFilterLevel: another film goes with strict, and stays with off", async () => {
    expect(await list({ streamFilterLevel: "strict" })).not.toContain("6");
    expect(await list({ streamFilterLevel: "off" })).toContain("6");
  });

  it("streamFilterLevel: a film shown under its Arabic name is still told apart from others", async () => {
    const arabic = { ...film, name: "ضوء الشمال", releaseTitle: film.name };
    const strict = await list({ streamFilterLevel: "strict" });
    expect(await list({ streamFilterLevel: "strict" }, undefined, arabic)).toEqual(strict);
    // Without a name to compare with, nothing is thrown away for its title.
    expect(await list({ streamFilterLevel: "strict" }, undefined, { ...film, name: "ضوء الشمال" })).toEqual(expect.arrayContaining(strict));
  });

  it("bandwidthMbps: a file too big for the line goes down", async () => {
    const harbor = { streamSort: "harbor" as Settings["streamSort"] };
    const free = await list({ ...harbor, bandwidthMbps: 0 });
    const slow = await list({ ...harbor, bandwidthMbps: 15 }); // 62 GB in two hours needs 69
    expect(free[0]).toBe("2");
    expect(slow.indexOf("2")).toBeGreaterThan(slow.indexOf("3"));
  });

  it("preferredLanguages: sources in those languages come first", async () => {
    const harbor = { streamSort: "harbor" as Settings["streamSort"] };
    const french = await list({ ...harbor, preferredLanguages: ["French"] });
    const arabic = await list({ ...harbor, preferredLanguages: ["Arabic"] });
    expect(french.indexOf("4")).toBeLessThan(french.indexOf("5"));
    expect(arabic.indexOf("5")).toBeLessThan(arabic.indexOf("4"));
  });
});

describe("copies that speak only Spanish", () => {
  const spanish = [
    torrent(7, "Northern.Light.2019.1080p.WEB-DL.Castellano.x264-GRP", 900, 9),
    torrent(8, "Northern Light (2019) [1080p] Español", 800, 8),
    torrent(9, "Northern.Light.2019.1080p.Dual.Lat.Eng.x264-GRP", 5, 4),
  ];
  beforeEach(() => SOURCES.unshift(...spanish));
  afterEach(() => void SOURCES.splice(0, spanish.length));

  it.each(["harbor", "addon"] as Settings["streamSort"][])("go last (%s order)", async (streamSort) => {
    expect((await list({ streamSort, preferredLanguages: ["English"] })).slice(-2).sort()).toEqual(["7", "8"]);
  });
  it("keep their place for a Spanish title and for who listens in Spanish", async () => {
    const wanted = await list({ streamSort: "addon", preferredLanguages: ["Spanish"] });
    const own = await list({ streamSort: "addon", preferredLanguages: ["English"] }, undefined, { ...film, originalLanguage: "es" } as Meta);
    for (const order of [wanted, own]) expect(order.indexOf("7")).toBeLessThan(order.indexOf("1"));
  });
});

describe("the language of a source", () => {
  const read = async (title: string) => {
    const { parseStream } = await import("./parser");
    return parseStream({ name: "Torrentio", title, infoHash: hash(1) } as never).audioLanguages;
  };
  it("is not read from its size or from a word in the title", async () => {
    expect(await read("Northern.Light.2019.1080p.BluRay.x264-GRP\n👤 320 💾 9.1 GB ⚙️ RARBG")).toEqual([]);
    expect(await read("Northern.Light.2019.1080p.FRENCH.x264-GRP\n👤 9 💾 700.5 GB")).toEqual(["French"]);
    expect(await read("Spider-Man.2002.1080p.BluRay.x264-GRP")).toEqual([]);
  });
  it("is read from names, codes and flags", async () => {
    expect(await read("Northern.Light.2019.1080p.CHI.x264-GRP")).toEqual(["Chinese"]);
    expect(await read("Northern.Light.2019.GB.1080p.x264-GRP")).toEqual(["English"]);
    expect(await read("Northern.Light.2019.1080p.x264-GRP\n💾 2 GB 🇸🇦")).toEqual(["Arabic"]);
    expect(await read("Northern.Light.2019.1080p.Dual.Audio.x264-GRP")).toEqual(["Multi"]);
    expect(await read("Luz del Norte 2019 [Español]")).toEqual(["Spanish"]);
    expect(await read("Northern Light 2019 1080p\n👤 9 💾 2 GB ⚙️ MejorTorrent")).toEqual(["Spanish"]);
    expect(await read("Northern.Light.2019.1080p.Sub.Español.x264-GRP")).toEqual([]);
  });
});

describe("rows as the known addons send them", () => {
  it("are read as they should be", async () => {
    const { verifyAddonSamples } = await import("./__fixtures__/verify");
    expect(verifyAddonSamples()).toEqual({ passed: 17, failed: [] });
  });
});

describe("requirePreferredLanguage", () => {
  it("hides only what names another language", async () => {
    const { parseStream } = await import("./parser");
    const { streamMatchesLangs, wantedLangs } = await import("@/components/player/stream-switcher/lang-utils");
    const langs = wantedLangs({ ...DEFAULT, preferredLanguages: ["Arabic"], preferredAudioLangs: ["Japanese"] }, { id: film.id });
    expect(langs).toEqual(["Arabic"]); // Japanese counts for anime
    expect(wantedLangs({ ...DEFAULT, preferredLanguages: ["Arabic"], preferredAudioLangs: [] }, { id: "kitsu:1" })).toEqual(["Arabic", "Japanese"]);
    const left = SOURCES.filter((s) => streamMatchesLangs(parseStream(s as never) as never, langs)).map((s) => s.infoHash[0]);
    expect(left).toEqual(["1", "2", "3", "5", "6"]);
  });
});

describe("customStreamFilters", () => {
  it("each field narrows the list", async () => {
    const { parseStream } = await import("./parser");
    const { matchesCustomFilter } = await import("./custom-filters");
    const parsed = SOURCES.map((s) => parseStream(s as never));
    const left = (f: Partial<CustomStreamFilter>) =>
      parsed.filter((s) => matchesCustomFilter(s, { id: "f", name: "f", ...f })).map((s) => s.infoHash![0]).join("");
    expect(left({})).toBe("123456");
    expect(left({ resolution: ["4K"] })).toBe("2");
    expect(left({ resolution: ["4K", "720p"] })).toBe("12");
    expect(left({ codec: ["AVC"] })).toBe("136");
    expect(left({ audio: ["DTS"] })).toBe("3");
    expect(left({ requireHdr: true })).toBe("2");
    expect(left({ minSeeders: 100 })).toBe("23");
    expect(left({ maxSizeGb: 3 })).toBe("1456");
    expect(left({ cachedOnly: true })).toBe("");
    expect(left({ source: ["WEB-DL"], maxSizeGb: 2.8 })).toMatch(/^1?45$/);
  });
});
