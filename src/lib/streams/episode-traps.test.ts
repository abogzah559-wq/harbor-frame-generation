// Names and packs that read as one episode and are another, as releases really have them.
import { describe, expect, it } from "vitest";
import { packEpisodes, parseEpisodeName, pickEpisodeFile, pickFilmFile, pickPackFile, sayEpisodeName, type EpisodeHint } from "./episode-file";
import { inReleaseNumbers, plainHint, type Listed } from "./episode-hint";
import { identityOf, isFileOfAnother, sameFile } from "./episode-identity";
import { fileBefore } from "./same-release";
import { judgeStream } from "./stream-episode";
import type { ScoredStream } from "./types";

const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const each = (from: number, to: number, name: (n: number) => string) => Array.from({ length: to - from + 1 }, (_, i) => name(from + i));
/** The one at `big` is the largest: it is what plays when nothing else decides. */
const files = (names: string[], big = 0) => names.map((name, i) => ({ name, size: i === big ? 9e9 : 1e9 + i }));
const got = (names: string[], hint: EpisodeHint, more: { fileIdx?: number; pack?: string; big?: number } = {}) => {
  const pick = pickEpisodeFile(files(names, more.big), hint, more);
  return pick && names[pick.index];
};
const link = (filename: string) => ({ addonId: "a", addonName: "A", url: "https://x.example/1", behaviorHints: { filename } }) as never;

describe("a title with a number in it is not a second episode", () => {
  it.each([
    ["Show - S02E01 - Episode 14 WEBDL-1080p.mkv", "S2E1"],
    ["Show.S02E01.Episode.9.1080p.mkv", "S2E1"],
    ["Show.S02E01.Episode.2.1080p.mkv", "S2E1"],
    ["La Casa de Papel - 2x01 - Capítulo 10.mkv", "S2E1"],
    ["Dark - S02E01 - Folge 11.mkv", "S2E1"],
    ["Show S01E03 - Episode 4.mkv", "S1E3"],
    ["Show.S01E05.Cap.6.mkv", "S1E5"],
    ["Mr.Robot.S03E02.eps3.1.undo.gz.1080p.mkv", "S3E2"],
    ["Mr.Robot.S02E01.eps2.0.unm4sk-pt1.tc.1080p.mkv", "S2E1"],
    ["show.s01e05.internal.hdtv.x264-e7.mkv", "S1E5"],
    ["Show [2.35] 05.mkv", "? (5)"],
  ])("%s", (name, read) => expect(sayEpisodeName(parseEpisodeName(name))).toBe(read));

  it.each([
    ["Show.S05E07-S05E08.mkv", "S5E7-8"],
    ["Show.S05E07.S05E08.mkv", "S5E7-8"],
    ["Show.S05E07E08.mkv", "S5E7-8"],
    ["Show S05E07 & E08.mkv", "S5E7-8"],
    ["Show S05E07 - E08 - Two.mkv", "S5E7-8"],
    ["Show Season 5 Episode 7 & Episode 8.mkv", "S5E7-8"],
    ["Show.S02E01.E02.E03.E04.mkv", "S2E1-4"],
    ["Show 1x05-1x06.mkv", "S1E5-6"],
    ["Show S01E05 (S02E06).mkv", "S1E5"],
    ["Friends 1x2.avi", "S1E2"],
    ["[Grp] 2x2 Shinobuden - 05 [DVD].mkv", "#5"],
    ["Show - 05 (2x8).mkv", "#5"],
    ["Show 第05-06話.mkv", "E5-6"],
    ["BlackMirrorS01E02.mkv", "S1E2"],
    ["Show.S01xE05.mkv", "S1E5"],
    ["[Sub] Show 第2季 - 05 [1080p].mkv", "S2E5"],
    ["[Sub] Show 第二季 第05集.mkv", "S2E5"],
    ["Show 第2期 第05話.mkv", "S2E5"],
    ["[Grp] Show 2nd Season - 05 [1080p].mkv", "S2E5"],
    ["Show/Season 2 10bit/05.mkv", "? (5)"],
  ])("but %s is read whole", (name, read) => expect(sayEpisodeName(parseEpisodeName(name))).toBe(read));

  it("so every file of the pack stays the file of one episode", () => {
    for (const name of [
      (n: number) => `Show - S02E${pad(n)} - Episode ${n + 13} WEBDL-1080p.mkv`,
      (n: number) => `Show - 2x${pad(n)} - Capítulo ${n + 9}.mkv`,
      (n: number) => `Show.S02E${pad(n)}.Episode.${n + 1}.1080p.mkv`,
      (n: number) => `Show.S02E${pad(n)}.eps2.${n}.name.mkv`,
    ]) {
      const names = each(1, 10, name);
      for (let e = 1; e <= 10; e++) {
        const pick = pickEpisodeFile(files(names), { season: 2, episode: e });
        expect(pick).toMatchObject({ index: e - 1, episodes: [e] });
      }
    }
  });
});

describe("a pack that names all its episodes at once", () => {
  it("is not one file with ten episodes in it", () => {
    const pack = { addonId: "a", addonName: "A", title: "Show.S01E01-E10.1080p.WEB-DL", url: "https://x.example/5" } as never;
    expect(judgeStream(pack, { season: 1, episode: 5 })).toMatchObject({ verdict: "within", episodes: undefined });
    expect(judgeStream(link("Show.S01E01-E10.1080p.mkv"), { season: 1, episode: 5 }).episodes).toEqual([5]);
    expect(judgeStream(link("Show.S01E05E06.mkv"), { season: 1, episode: 5 }).episodes).toEqual([5, 6]);
  });
  it.each(["Show.S01E01-10.1080p.WEB-DL", "Шоу / Show [S01E01-08 из 08] (2020) WEB-DL 1080p", "Show S01E01-S01E10 1080p"])("has the fifth too: %s", (title) => {
    const pack = { addonId: "a", addonName: "A", title, infoHash: "a".repeat(40) } as never;
    expect(judgeStream(pack, { season: 1, episode: 5 }).verdict).toBe("within");
    expect(judgeStream(pack, { season: 1, episode: 12 }).verdict).toBe("other");
  });
});

describe("a pack of the season before", () => {
  const next: EpisodeHint = { season: 2, episode: 1, absolute: 13 };
  it.each([
    ["[Grp] Show (01-12) [1080p] [Batch]", (n: number) => `[Grp] Show - ${pad(n)} [1080p].mkv`],
    ["Show Complete", (n: number) => `Show Complete/${pad(n)} - Name.mkv`],
    ["Show", (n: number) => `Miniseries Ep${pad(n)}.mkv`],
  ])("does not play its first episode again: %s", (pack, name) => {
    expect(got(each(1, 12, name), next, { pack })).toBeNull();
    expect(got(each(1, 12, name), { season: 2, episode: 1 }, { pack })).toBeNull();
    expect(got(each(1, 12, name), { season: 1, episode: 1 }, { pack })).toBe(name(1));
  });
  it("is the right one when it says so, or goes on", () => {
    const names = each(1, 12, (n) => `[Grp] Show - ${pad(n)} [1080p].mkv`);
    expect(got(names, next, { pack: "[Grp] Show S2 [1080p]" })).toBe(names[0]);
    expect(got(each(1, 24, (n) => `Show ${pad(n)}.avi`), { ...next, titles: each(1, 12, (n) => `Name ${n}`).map((title, i) => ({ episode: i + 1, title })) })).toBe("Show 13.avi");
  });
});

describe("numbers of the whole show", () => {
  const naruto = each(1, 120, (n) => `Naruto ${pad(n, 3)}.avi`);
  const hint: EpisodeHint = { season: 2, episode: 5, absolute: 57 };
  it("are taken for what the addon and the season say, and never for the season's own", () => {
    expect(got(naruto, { ...hint, filename: "Naruto 057.avi" })).toBe("Naruto 057.avi");
    expect(got(naruto, hint, { fileIdx: 56 })).toBe("Naruto 057.avi");
    expect(got(naruto, hint)).toBeNull();
    expect(got(naruto, { ...hint, after: { name: "Naruto 056.avi", by: 1 } })).toBe("Naruto 057.avi");
    expect(got(naruto, { ...hint, titles: each(1, 48, (n) => `Name ${n}`).map((title, i) => ({ episode: i + 1, title })) })).toBe("Naruto 057.avi");
  });
  it("stand behind a season that goes on counting", () => {
    const kaisen = each(25, 47, (n) => `Jujutsu.Kaisen.S02E${n}.1080p.CR.WEB-DL.mkv`);
    const first: EpisodeHint = { season: 2, episode: 1, absolute: 25, entryEpisode: 1 };
    expect(got(kaisen, first, { big: 9 })).toBe(kaisen[0]);
    expect(judgeStream(link("Attack.on.Titan.S04E76.1080p.mkv"), { season: 4, episode: 17, absolute: 76, entryEpisode: 1 }).verdict).toBe("same");
    // A number that the season has itself is its own.
    const titles = each(1, 22, (n) => `Name ${n}`).map((title, i) => ({ episode: i + 1, title }));
    expect(judgeStream(link("Show.S02E13.mkv"), { season: 2, episode: 7, absolute: 13, titles }).verdict).toBe("other");
  });
  it("name the files of a season that is saved", () => {
    const names = each(25, 30, (n) => `[SubsPlease] Jujutsu Kaisen - ${n} (1080p) [81BBB3F0].mkv`);
    expect(packEpisodes(files(names), 2, null, { episode: 1, absolute: 25 })).toEqual([1, 2, 3, 4, 5, 6]);
    expect(packEpisodes(files(["Show.S02E05-S02E06.mkv", "Show.S02E07.mkv"]), 2)).toEqual([5, 7]);
    expect(packEpisodes(files(each(1, 3, (n) => `Show 1x${n}.avi`)), 1)).toEqual([1, 2, 3]);
  });
});

describe("a season beside another one", () => {
  const fifth: EpisodeHint = { season: 2, episode: 5, absolute: 29, entryEpisode: 5 };
  it.each([
    ["Show S1/[Grp] Show", "Show S2/[Grp] Show"],
    ["[Grp] Show", "[Grp] Show S2"],
    ["[Grp] Show", "Season 2/[Grp] Show"],
  ])("%s, %s", (one, two) => {
    const names = [...each(1, 24, (n) => `${one} - ${pad(n)} [1080p].mkv`), ...each(1, 23, (n) => `${two} - ${pad(n)} [1080p].mkv`)];
    for (const big of [4, 28]) {
      expect(got(names, fifth, { big })).toBe(names[28]);
      expect(got(names, { season: 1, episode: 5, absolute: 5, entryEpisode: 5 }, { big })).toBe(names[4]);
      expect(got(names, { season: 3, episode: 5, absolute: 52, entryEpisode: 5 }, { big })).toBeNull();
    }
  });
  it("is not in a pack of the first, whatever its entry counts", () => {
    expect(got(each(1, 24, (n) => `Jujutsu.Kaisen.S01E${pad(n)}.mkv`), fifth)).toBeNull();
    expect(got(each(1, 13, (n) => `Bleach.TYBW.S01E${pad(n)}.mkv`), { season: 17, episode: 14, absolute: 380, entryEpisode: 1 })).toBeNull();
    expect(got(each(1, 12, (n) => `Show.S01E${pad(n)}.mkv`), { season: 2, episode: 13, absolute: 25, entryEpisode: 1 })).toBeNull();
    expect(judgeStream(link("Show.S01E05.mkv"), fifth).verdict).toBe("other");
    expect(judgeStream(link("Show.S03E05.mkv"), fifth).verdict).toBe("other");
    const both = [...each(1, 24, (n) => `Show.S01E${pad(n)}.mkv`), ...each(1, 23, (n) => `Show.S02E${pad(n)}.mkv`)];
    expect(got(both, { ...fifth, filename: both[4] }, { fileIdx: 4 })).toBe(both[28]);
    // The pack that the last of the first season was played from.
    const first = each(1, 24, (n) => `[Grp] Show - ${pad(n)} [1080p].mkv`);
    const over: EpisodeHint = { season: 2, episode: 1, absolute: 25, entryEpisode: 1 };
    expect(got(first, { ...over, after: { name: first[23], by: 0, season: 1 } })).toBeNull();
    expect(got([...first, "[Grp] Show - 25 [1080p].mkv"], { ...over, after: { name: first[23], by: 0, season: 1 } })).toBe("[Grp] Show - 25 [1080p].mkv");
  });
  it("counts from 1 in its folder although the show has the number too", () => {
    const names = each(1, 24, (n) => `Mob Psycho 100 S2/[Grp] Mob Psycho 100 - ${pad(n)}.mkv`);
    for (let e = 1; e <= 24; e++) {
      for (const entryEpisode of [null, e]) {
        const hint: EpisodeHint = { season: 2, episode: e, absolute: 12 + e, entryEpisode };
        expect(got(names, hint, { big: Math.min(23, e + 11) })).toBe(names[e - 1]);
        expect(got(each(1, 24, (n) => `[Grp] Mob Psycho 100 - ${pad(n)}.mkv`), hint, { pack: "[Grp] Mob Psycho 100 S2", big: Math.min(23, e + 11) })).toBe(`[Grp] Mob Psycho 100 - ${pad(e)}.mkv`);
        // It has to be known of a season that it does not start at 1.
        const goesOn = got(each(13, 36, (n) => `Show S02E${n}.mkv`), hint, { big: 0 });
        expect(goesOn).toBe(entryEpisode != null ? `Show S02E${e + 12}.mkv` : e < 13 ? null : `Show S02E${e}.mkv`);
      }
    }
    // As long as the season is, with no word of a season: it is the season.
    const titles = each(1, 24, (n) => `Name ${n}`).map((title, i) => ({ episode: i + 1, title }));
    const alone = each(1, 24, (n) => `[Grp] Show Kai - ${pad(n)}.mkv`);
    expect(got(alone, { season: 2, episode: 1, absolute: 13, entryEpisode: 1, titles }, { big: 12 })).toBe(alone[0]);
  });
  it("is known by its number where the site has it as a show of its own", () => {
    const names = each(1, 12, (n) => `[Grp] Show 2nd Season - ${pad(n)} [1080p].mkv`);
    expect(got(names, { season: 1, episode: 5, entryEpisode: 5, unsure: true })).toBe(names[4]);
    expect(got(names, { season: 1, episode: 17, absolute: 17, entryEpisode: 5 })).toBe(names[4]);
    const folder = each(1, 12, (n) => `Show 2nd Season/[Grp] Show - ${pad(n)}.mkv`);
    expect(got(folder, { season: 1, episode: 5, entryEpisode: 5, unsure: true })).toBe(folder[4]);
  });
});

describe("an entry of an anime", () => {
  const all = each(1, 59, (n) => `[Grp] Attack on Titan - ${pad(n)} [1080p].mkv`);
  const seasons = [
    ...each(1, 25, (n) => `Attack on Titan/Season 1/Attack on Titan - S01E${pad(n)}.mkv`),
    ...each(1, 12, (n) => `Attack on Titan/Season 2/Attack on Titan - S02E${pad(n)}.mkv`),
  ];
  const unsure: EpisodeHint = { season: 1, episode: 5, entryEpisode: 5, unsure: true };

  it("is counted as the show where the pack has all of it", () => {
    for (const big of [4, 29]) expect(got(all, { season: 2, episode: 5, absolute: 30, entryEpisode: 5 }, { big })).toBe(all[29]);
  });
  it("is the file its addon names, whatever the number could mean", () => {
    expect(got(seasons, { ...unsure, filename: "Attack on Titan - S02E05.mkv" }, { fileIdx: 29 })).toBe(seasons[29]);
    expect(got(all, { ...unsure, filename: all[29] }, { fileIdx: 29 })).toBe(all[29]);
    const ova = [...each(1, 12, (n) => `[Grp] Show - ${pad(n)} [1080p].mkv`), "[Grp] Show OVA - 01 [1080p].mkv", "[Grp] Show Movie [1080p].mkv"];
    expect(got(ova, { season: 1, episode: 1, entryEpisode: 1, unsure: true, filename: ova[12] }, { fileIdx: 12 })).toBe(ova[12]);
    expect(got(ova, { season: 1, episode: 1, entryEpisode: 1, unsure: true, filename: ova[13] }, { fileIdx: 13 })).toBe(ova[13]);
    expect(got(ova, { season: 0, episode: 1, entryEpisode: 1, filename: ova[12] }, { fileIdx: 12 })).toBe(ova[12]);
    expect(got(ova, { season: 0, episode: 1, entryEpisode: 1 })).toBe(ova[12]);
  });
  it("goes on in the way its pack has counted so far", () => {
    expect(got(seasons, { ...unsure, episode: 6, entryEpisode: 6, after: { name: seasons[29], by: 1 } })).toBe(seasons[30]);
    expect(got(all, { ...unsure, episode: 6, entryEpisode: 6, after: { name: all[29], by: 1 } })).toBe(all[30]);
    expect(got(all, { ...unsure, episode: 4, entryEpisode: 4, after: { name: all[29], by: -1 } })).toBe(all[28]);
  });
  it("is not turned down for a season that the sites do not agree on", () => {
    const bleach: EpisodeHint = { season: 17, episode: 14, absolute: 380, entryEpisode: 1 };
    const verdict = (name: string) => judgeStream(link(name), bleach).verdict;
    expect(verdict("Bleach.Thousand-Year.Blood.War.S01E14.1080p.WEB-DL.mkv")).toBe("unknown");
    expect(verdict("Bleach - Thousand-Year Blood War - S02E01 [1080p].mkv")).toBe("unknown");
    expect(verdict("Bleach.Thousand-Year.Blood.War.S01E07.1080p.WEB-DL.mkv")).toBe("other");
    expect(got(each(1, 26, (n) => `Bleach.TYBW.S01E${pad(n)}.mkv`), { ...bleach, after: { name: "Bleach.TYBW.S01E13.mkv", by: 1 } })).toBe("Bleach.TYBW.S01E14.mkv");
    // Either of two: another source is asked.
    expect(got(each(1, 26, (n) => `Bleach.TYBW.S01E${pad(n)}.mkv`), bleach)).toBeNull();
  });
  it("is known for one without the number of its site as well", () => {
    expect(plainHint({ season: 1, episode: 5 }, "kitsu:20958")).toMatchObject({ unsure: true, entryEpisode: 5 });
    expect(plainHint({ season: 1, episode: 5 }, "tt0386676")).toMatchObject({ unsure: false, entryEpisode: null });
    expect(plainHint({ season: 1, episode: 5, imdbSeason: 2, imdbEpisode: 5 }, "kitsu:20958")).toMatchObject({ unsure: false, season: 2 });
  });
});

describe("the specials", () => {
  const pack = [...each(1, 10, (n) => `Show/Season 1/Show.S01E${pad(n)}.mkv`), "Show/Specials/The Christmas Special.mkv", "Show/Specials/Making Waves.mkv", "Show/Specials/Trailer.mkv"];
  it("are found by the addon's file and by their name", () => {
    expect(got(pack, { season: 0, episode: 1, filename: "The Christmas Special.mkv" }, { fileIdx: 10 })).toBe(pack[10]);
    expect(got(pack, { season: 0, episode: 2, titles: [{ episode: 1, title: "The Christmas Special" }, { episode: 2, title: "Making Waves" }] })).toBe(pack[11]);
    expect(got(pack, { season: 0, episode: 7 })).toBeNull();
  });
  it("are in a folder of their own, and what is told about an episode is not it", () => {
    const sp = [...each(1, 12, (n) => `Show/[Grp] Show [${pad(n)}].mkv`), "Show/SP/[Grp] Show [01].mkv", "Show/SP/[Grp] Show [02].mkv"];
    expect(got(sp, { season: 0, episode: 2 })).toBe(sp[13]);
    expect(got(sp, { season: 1, episode: 2 }, { big: 13 })).toBe(sp[1]);
    const about = [...each(1, 2, (n) => `Show.S01E${pad(n)}.mkv`), ...each(1, 4, (n) => `Featurettes/Inside Episode ${n}.mkv`)];
    expect(got(about, { season: 1, episode: 2 }, { big: 3 })).toBe(about[1]);
    expect(got(about, { season: 1, episode: 3 })).toBeNull();
    expect(got([...about, "Show.S01E03.The.Interview.mkv"], { season: 1, episode: 3 })).toBe("Show.S01E03.The.Interview.mkv");
  });
  it("are not the first episodes of the show", () => {
    expect(got(each(1, 12, (n) => `[Grp] Show - ${pad(n)} [1080p].mkv`), { season: 0, episode: 1, entryEpisode: 1 })).toBeNull();
  });
  it("do not hide the episodes when there are more of them", () => {
    const names = [...each(1, 6, (n) => `Show/${pad(n)} - Name.mkv`), ...each(1, 8, (n) => `Show/Extras/${pad(n)} - Clip.mkv`)];
    expect(got(names, { season: 1, episode: 3 }, { big: 8 })).toBe(names[2]);
  });
  it("are not what a folder says that holds everything", () => {
    const root = "[Grp] Show (TV + OVA + Specials) [BD 1080p]";
    const names = [...each(1, 12, (n) => `${root}/[Grp] Show - ${pad(n)} [1080p].mkv`), `${root}/OVA/[Grp] Show OVA - 01 [1080p].mkv`];
    expect(got(names, { season: 1, episode: 1 }, { big: 12 })).toBe(names[0]);
  });
});

describe("an episode with the name of the show", () => {
  const titles = [{ episode: 1, title: "Dexter" }, { episode: 5, title: "Love American Style" }, { episode: 7, title: "Circle of Friends" }];
  it("is not what every file is called", () => {
    const named = each(1, 12, (n) => `S01E${pad(n)} - Dexter 720p.mkv`);
    expect(got(named, { season: 1, episode: 5, titles })).toBe(named[4]);
    expect(got(each(1, 12, (n) => `dexter.1${pad(n)}.hdtv-lol.avi`), { season: 1, episode: 7, titles })).toBe("dexter.107.hdtv-lol.avi");
    expect(judgeStream(link("dexter.107.hdtv-lol.avi"), { season: 1, episode: 7, titles }).verdict).toBe("same");
  });
});

describe("the same name in another season", () => {
  const list = (season: number, titles: string[]): Listed[] => titles.map((title, i) => ({ season, episode: i + 1, title }));
  const shown = (titles: string[]) => titles.map((title, i) => ({ episode: i + 1, title }));
  it("does not move the search there", () => {
    const listed = [...list(1, ["Pilot", "Homecoming", "Three"]), ...list(3, ["A new day", "Home Coming", "Finale"])];
    expect(inReleaseNumbers(shown(["A new day", "Homecoming", "Finale"]), listed, 3, 2)).toMatchObject({ season: 3, episode: 2 });
    const talent = [...list(1, ["Auditions 1", "Auditions 2", "Grand Finale"]), ...list(2, ["Auditions", "Week 2", "The Grand Finale, Part 1"])];
    expect(inReleaseNumbers(shown(["Auditions", "Week 2", "Grand Finale"]), talent, 2, 3)).toMatchObject({ season: 2, episode: 3 });
    const party = [{ season: 1, episode: 9, title: "Christmas Special" }, { season: 2, episode: 9, title: "The Christmas Party" }];
    expect(inReleaseNumbers([{ episode: 9, title: "Christmas Special" }], party, 2, 9)).toMatchObject({ season: 2, episode: 9 });
  });
  it("does where the seasons are cut in another place", () => {
    const names = ["The first story", "The second story", "The third story", "The fourth story"];
    expect(inReleaseNumbers(shown(names), [...list(1, ["Other", ...names.slice(0, 0)]), ...list(2, ["Before it all", "Still before"]), ...list(3, names)], 2, 2)).toMatchObject({ season: 3, episode: 2 });
  });
});

describe("the file that played before", () => {
  const ref = (fileName: string) => ({ fileName, fileSize: 21e9, infoHash: null }) as never;
  it("is not known by the name of its pack", () => {
    const of = (e: number) => identityOf(ref("Show.S01.1080p.WEB-DL.x264-GRP"), `https://addon.example/playback/hash/${e}`);
    const before = { metaId: "tt1", season: 1, episode: 1, covers: [1], file: { ...of(1), bytes: 2.1e9, durationSec: 2600 }, ref: null };
    expect(isFileOfAnother({ metaId: "tt1", season: 1, episode: 2 }, of(2), before)).toBe(false);
    const file = (e: number) => identityOf(ref("Show.S01E01E02.mkv"), `https://addon.example/playback/hash/${e}`);
    expect(sameFile(file(1), file(2))).toBe(true);
  });
  it("says how its pack counts, forward and back", () => {
    const infoHash = "b".repeat(40);
    const before = { metaId: "tt1", season: 2, episode: 4, covers: [4, 5], file: {}, ref: { infoHash, fileName: "Show 056.avi" } } as never;
    const pack = { infoHash } as ScoredStream;
    expect(fileBefore(pack, "tt1", { season: 2, episode: 6 }, before)).toEqual({ name: "Show 056.avi", by: 1 });
    expect(fileBefore(pack, "tt1", { season: 2, episode: 3 }, before)).toEqual({ name: "Show 056.avi", by: -1 });
    expect(fileBefore(pack, "tt1", { season: 3, episode: 1 }, before)).toEqual({ name: "Show 056.avi", by: 0, season: 2 });
    expect(fileBefore(pack, "tt2", { season: 2, episode: 6 }, before)).toBeNull();
    expect(fileBefore({ infoHash: "c".repeat(40) } as ScoredStream, "tt1", { season: 2, episode: 6 }, before)).toBeNull();
  });
});

it("a room plays the file of the one who leads it", () => {
  const names = ["Show.S05E13E14.mkv", "Show.S05E14E15.mkv", "Show.S05E16.mkv"];
  expect(pickPackFile(files(names), { season: 5, episode: 13, shared: true }, { fileIdx: 1, inOrder: true })?.index).toBe(1);
  expect(pickPackFile(files(names), { season: 5, episode: 13 }, { fileIdx: 1, inOrder: true })?.index).toBe(0);
});

it("a film on a disc image is not the sample beside it", () => {
  const list = [{ name: "Film.iso", size: 4e10 }, { name: "sample.mkv", size: 5e7 }, { name: "readme.txt", size: 9e10 }];
  expect(pickFilmFile(list, { fileIdx: 0 })).toBe(0);
  expect(pickFilmFile(list, { fileIdx: 2 })).toBe(1);
});
