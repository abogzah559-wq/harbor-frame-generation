import { describe, expect, it } from "vitest";
import * as packs from "./__fixtures__/episode-packs";
import {
  episodesHeld,
  judgeEpisodeName,
  packEpisodes,
  parseEpisodeName,
  pickEpisodeFile,
  pickFilmFile,
  sayEpisodeName,
  type EpisodeHint,
} from "./episode-file";

const files = (names: string[]) => names.map((name, i) => ({ name, size: (700 + i) * 1024 * 1024 }));
const ask = (season: number, episode: number, more: Partial<EpisodeHint> = {}): EpisodeHint => ({ season, episode, ...more });

/** name, what is asked for, what the name says, whether it is that episode */
const NAMES: Array<[string, number, number, string, "same" | "within" | "other" | "unknown", Partial<EpisodeHint>?]> = [
  // The cases that played another episode, or the same one again.
  ["The.Office.US.S05E01E02.Weight.Loss.1080p.mkv", 5, 2, "S5E1-2", "within"],
  ["The.Office.US.S04E18E19.Goodbye.Toby.1080p.mkv", 4, 19, "S4E18-19", "within"],
  ["The Office - 4x18-19 - Goodbye, Toby.mkv", 4, 19, "S4E18-19", "within"],
  ["Season 5 Episode 07 - Customer Survey.mkv", 5, 7, "S5E7", "same"],
  ["The.Office.507.Customer.Survey.mkv", 5, 7, "? (507)", "same"],
  ["Show.S20E01.2019.1080p.WEB.mkv", 20, 19, "S20E1", "other"],
  ["Show.S10E01.1080p.WEB.mkv", 10, 80, "S10E1", "other"],
  ["Show.S19E01.1920x1080.mkv", 19, 20, "S19E1", "other"],
  ["[Group] Anime - 11 [1080p].mkv", 1, 1, "#11", "other"],
  ["[Group] Anime - 11 [1080p].mkv", 1, 11, "#11", "same"],
  // One number.
  ["The.Office.S05E07.720p.mkv", 5, 7, "S5E7", "same"],
  ["The.Office.S05.E07.720p.mkv", 5, 7, "S5E7", "same"],
  ["The Office S05 E07.mkv", 5, 7, "S5E7", "same"],
  ["the.office.s5e7.mkv", 5, 7, "S5E7", "same"],
  ["The Office - 5x07 - Business Trip.mkv", 5, 7, "S5E7", "same"],
  ["The.Office.05x02.Weight Loss seconda parte.ITA.WEBRIP.x264-NST.mkv", 5, 2, "S5E2", "same"],
  ["Season 5, Episode 07.mkv", 5, 7, "S5E7", "same"],
  ["The Office US Season 5 Ep. 07 HD.mkv", 5, 7, "S5E7", "same"],
  ["[5.02] Business Ethics.avi", 5, 2, "S5E2", "same"],
  ["The Office - Temp.5 [BRRIP][Cap.508][Spanish][www.example.com].avi", 5, 8, "S5E8", "same"],
  ["The Office Temporada 5 Capitulo 7.avi", 5, 7, "S5E7", "same"],
  ["Tatort Staffel 5 Folge 12.mkv", 5, 12, "S5E12", "same"],
  ["The.Office.S05E07.PROPER.HDTV.XviD-LOL.avi", 5, 7, "S5E7", "same"],
  ["The Office (US) (2005) - S05E02 - Business Ethics (1080p BluRay x265 Silence).mkv", 5, 2, "S5E2", "same"],
  ["The Office S05E19 720p BluRay x265 HEVC-FrogPerson- Golden Ticket.mkv", 5, 19, "S5E19", "same"],
  ["Reacher. S03E01. Persuader. 2160P. AMZN WEB-DL. DDP5.1 Atmos. HDR. HEVC-265-APEX. POOTLED.mkv", 3, 1, "S3E1", "same"],
  ["Reacher.S03E01.2160p.HDR10Plus.DV.WEBRip.6CH.x265.HEVC-PSA.mkv", 3, 1, "S3E1", "same"],
  ["Джек Ричер.S03E01.WEB-DL.2160p.DV.mp4", 3, 1, "S3E1", "same"],
  ["The Daily Show S2019E05.mkv", 2019, 5, "S2019E5", "same"],
  ["24.S01E05.4.00.A.M.-5.00.A.M.720p.mkv", 1, 5, "S1E5", "same"],
  ["1923.S01E02.1080p.WEB.H264.mkv", 1, 2, "S1E2", "same"],
  // Two or more.
  ["The Office (US) (2005) - S04E18-E19 - Goodbye, Toby (1080p BluRay x265 Silence).mkv", 4, 19, "S4E18-19", "within"],
  ["The.Office.US.S04E18-19.1080p.AMZN.WEB.x264-MRSK.mkv", 4, 18, "S4E18-19", "within"],
  ["S04E18 + 19 Goodbye, Toby.mp4", 4, 19, "S4E18-19", "within"],
  ["S05E01 + 2 Weight Loss.mp4", 5, 2, "S5E1-2", "within"],
  ["The.Office S04E18&19 - Goodbye, Toby [720p].mkv", 4, 19, "S4E18-19", "within"],
  ["The Office S04E18+E19 Goodbye Toby.mp4", 4, 19, "S4E18-19", "within"],
  ["[4.18.19] Goodbye, Toby.avi", 4, 19, "S4E18-19", "within"],
  ["[4.05.6] Launch Party.avi", 4, 6, "S4E5-6", "within"],
  ["The.Office.US.4x05-06.Party.Online.iTALiAN.DLMux.XviD-DarkSideMux.avi", 4, 6, "S4E5-6", "within"],
  ["Show 4x18x19.avi", 4, 19, "S4E18-19", "within"],
  ["Show 4x18-4x19.avi", 4, 19, "S4E18-19", "within"],
  ["Show.S01E01-E04.720p.mkv", 1, 3, "S1E1-4", "within"],
  ["Show.S01E01E02E03.720p.mkv", 1, 3, "S1E1-3", "within"],
  ["Show - S01E01 & E02.mkv", 1, 2, "S1E1-2", "within"],
  ["Show S01 Episodes 01-02.mkv", 1, 2, "S1E1-2", "within"],
  // What stands after the number is not a second one.
  ["The.Simpsons.S20E20.1080p.BluRay.x265-KONTRAST.mp4", 20, 21, "S20E20", "other"],
  ["Show.S05E01-1080p.mkv", 5, 10, "S5E1", "other"],
  ["Show.S05E01-720p.mkv", 5, 7, "S5E1", "other"],
  ["Show S05E01-10bit.mkv", 5, 10, "S5E1", "other"],
  ["Show S05E01-2019.mkv", 5, 20, "S5E1", "other"],
  ["Show.S05E01.DDP5.1.H.264-GRP.mkv", 5, 5, "S5E1", "other"],
  ["Show.S02E04.DD5.1x264-GRP.mkv", 1, 26, "S2E4", "other"],
  ["Show.S01E10.1280x720.x264.mkv", 1, 12, "S1E10", "other"],
  ["Show.S01E02.60fps.4K.HDR10.mkv", 1, 10, "S1E2", "other"],
  ["Show.S01E02.v2.mkv", 1, 2, "S1E2", "same"],
  ["law.and.order.svu.s20e24.1080p.hdtv.x264-lucidtv.mkv", 20, 24, "S20E24", "same"],
  ["Law & Order Special Victims Unit - 20x17 - Missing.mp4", 20, 17, "S20E17", "same"],
  ["The Simpsons (1989) - S19E20 - All About Lisa [DSNP WEBDL-1080p][EAC3 5.1][h264]-HONE.mkv", 19, 20, "S19E20", "same"],
  ["The Office (US) - S00E02 - Webisodes Kevin's Bank Loan 480p.mkv", 4, 2, "S0E2", "other"],
  // The season is in the folder.
  ["The Office Season 5/Episode 7.mkv", 5, 7, "S5E7", "same"],
  ["The Office/Season 5/Episode 7 - Business Trip-syn.mkv", 5, 7, "S5E7", "same"],
  ["The Office/Season 4/Episode 7 - Survivor Man-syn.mkv", 5, 7, "S4E7", "other"],
  ["The.Office.US.S05.1080p/E07 Customer Survey.mp4", 5, 7, "S5E7", "same"],
  ["The Office (Season 05)/Ep07.mkv", 5, 7, "S5E7", "same"],
  // Of which season, it does not say.
  ["Show S01-S09/Ep07.mkv", 5, 7, "E7", "unknown"],
  ["Show Seasons 1 to 7/Ep07.mkv", 5, 7, "E7", "unknown"],
  // Anime.
  ["[SubsPlease] One Piece - 1122 (1080p) [5262249D].mkv", 1, 1122, "#1122", "same"],
  ["[SubsPlease] One Piece - 1122 (1080p) [5262249D].mkv", 22, 37, "#1122", "same", { absolute: 1122 }],
  ["One.Piece.S01E1122.The.Last.Lesson!.2160p.B-Global.WEB-DL.JPN.AAC2.0.H.264.mkv", 22, 37, "S1E1122", "same", { absolute: 1122 }],
  ["[CR] One Piece_ Egghead Island (1089-1122) - S14E1122 [1080p].mkv", 22, 37, "S14E1122", "same", { absolute: 1122 }],
  ["One Piece AKA Wan pîsu S22E037 1080p CR WEBRip DUAL AAC 2.0 AV1-knyf1e.mkv", 22, 37, "S22E37", "same", { absolute: 1122 }],
  ["One Piece EP100 MULTi 1080p NF WEB-DL AAC2.0 AV1-Tsundere-Raws.mkv", 1, 100, "E100", "same"],
  ["[Feibanyama] One Piece EP0001 [IQIYI WebRip 2160p HEVC OPUS Multi-Audio Multi-Subs].mkv", 1, 1, "E1", "same"],
  ["One Piece - 060 - Through The Sky They Soar The 1000 Year Legend Lives Again.mkv", 1, 60, "#60", "same"],
  ["[Judas] Shingeki no Kyojin S2 - 12.mkv", 2, 12, "S2E12", "same", { absolute: 37 }],
  ["[SOFCJ-Raws] Shingeki no Kyojin - S1 - E11 [WEB-DL KP 1080p].mkv", 1, 11, "S1E11", "same"],
  ["[Trix] Shingeki no Kyojin S02E12 (37) (BD 1080p AV1) [D8B33934].mkv", 2, 12, "S2E12", "same", { absolute: 37 }],
  ["[Anime Time] Attack on Titan - 37.mkv", 2, 12, "#37", "same", { absolute: 37 }],
  ["[Anime Time] Attack on Titan - 12.mkv", 2, 12, "#12", "unknown", { absolute: 37 }],
  ["[Anime Time] Attack on Titan - 11.mkv", 2, 12, "#11", "other", { absolute: 37 }],
  ["Attack on Titan - S01E01.mkv", 2, 1, "S1E1", "other", { absolute: 26, entryEpisode: 1 }],
  ["[MTBB] Shingeki no Kyojin - 01v2 (BD 1080p) [0FE64CCD].mkv", 1, 1, "#1", "same"],
  ["[BeanSub&FZSD&VCB-Studio] Jujutsu Kaisen [37][Ma10p_1080p][x265_flac].mkv", 2, 13, "#37", "same", { absolute: 37 }],
  ["JUJUTSU.KAISEN.Season.2.E13.Red.Scale.2160p.B-Global.WEB-DL.AAC2.0.H264.mkv", 2, 13, "S2E13", "same"],
  ["Frieren- Beyond Journey's End E1 The Journey's End 2160p B-Global WEB-DL x264 [Japanese] (AAC 2.0).mkv", 1, 1, "E1", "same"],
  ["[aL] Sousou no Frieren (2023) - 01 (WEB 2160p H.265 AAC).mkv", 1, 1, "#1", "same"],
  ["S01E01-The Journey's End [18D1CE8D].mkv", 1, 1, "S1E1", "same"],
  ["[HatSubs] One Piece 1122 (WEB 1080p) [4FEADBCC].mkv", 22, 37, "? (1122)", "unknown", { absolute: 1122 }],
  ["Show - 01-02 [1080p].mkv", 1, 2, "#1-2", "within"],
  // Nothing to go by.
  ["Business Ethics.mkv", 5, 2, "?", "unknown"],
  ["disc1_t03.mkv", 5, 3, "?", "unknown"],
];

describe("what a file name says of the episode", () => {
  it("has enough names to mean something", () => {
    expect(NAMES.length).toBeGreaterThanOrEqual(80);
  });
  it.each(NAMES)("%s for %i:%i", (name, season, episode, read, verdict, more) => {
    const parsed = parseEpisodeName(name);
    expect(sayEpisodeName(parsed)).toBe(read);
    expect(judgeEpisodeName(parsed, ask(season, episode, more))).toBe(verdict);
  });

  it("does not turn down a number it cannot be sure of", () => {
    const hint = ask(1, 1, { unsure: true });
    expect(judgeEpisodeName(parseEpisodeName("Attack on Titan - S02E01.mkv"), hint)).toBe("unknown");
    expect(judgeEpisodeName(parseEpisodeName("Attack on Titan - S01E01.mkv"), hint)).toBe("same");
  });
});

/** The names of the files, episode by episode. */
const mapped = (pack: packs.Pack, season: number, episodes: number, more: (episode: number) => Partial<EpisodeHint> = () => ({})) =>
  Array.from({ length: episodes }, (_, i) => {
    const pick = pickEpisodeFile(files(pack.files), ask(season, i + 1, more(i + 1)), { pack: pack.pack });
    return pick && { ...pick, name: pack.files[pick.index] };
  });

const distinct = (picks: Array<{ index: number } | null>) => {
  const got = picks.filter((p) => p != null).map((p) => p.index);
  return new Set(got).size === got.length;
};

describe("which file of a pack an episode gets", () => {
  const five = { titles: packs.titled(packs.OFFICE_5) };
  const four = { titles: packs.titled(packs.OFFICE_4) };

  it("takes every episode from a pack that counts as the list does", () => {
    for (const more of [{}, five]) {
      const picks = mapped(packs.S5_AS_LISTED, 5, 26, () => more);
      expect(picks.map((p) => p?.index)).toEqual(packs.S5_AS_LISTED.files.map((_, i) => i));
      expect(picks.every((p) => p?.how === "name" && p.episodes.length === 1)).toBe(true);
    }
  });

  it("follows the story, not the number, in a pack that counts as the discs do", () => {
    const picks = mapped(packs.S5_DISC, 5, 26, () => five);
    expect(picks.map((p) => p?.index)).toEqual(packs.S5_DISC.files.map((_, i) => i));
    expect(picks[0]).toMatchObject({ how: "range", episodes: [1] });
    expect(picks[1]).toMatchObject({ how: "title", episodes: [2], name: expect.stringContaining("Business.Ethics") });
    expect(picks[12]).toMatchObject({ episodes: [13], name: expect.stringContaining("S05E14E15.Stress.Relief") });
    expect(picks[25]?.name).toContain("Company.Picnic");
  });

  it("knows a double from its number when the list has no names", () => {
    const picks = mapped(packs.S5_DISC, 5, 26);
    expect(picks[0]).toMatchObject({ index: 0, how: "range", episodes: [1, 2] });
    expect(picks[1]).toMatchObject({ index: 0, how: "range", episodes: [1, 2] });
    expect(picks[2]).toMatchObject({ index: 1, how: "name", episodes: [3] });
    expect(picks[14]).toMatchObject({ index: 12, how: "range", episodes: [14, 15] });
  });

  it("holds both halves of a double that the list counts twice", () => {
    for (const more of [{}, four]) {
      const picks = mapped(packs.S4_DOUBLES, 4, 19, () => more);
      expect(picks.map((p) => p?.index)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13]);
      expect(picks[17]?.episodes).toEqual([18, 19]);
      expect(picks[18]?.episodes).toEqual([18, 19]);
      expect(picks[8]?.episodes).toEqual([9]);
    }
  });

  it("finds the story in a pack that counts every long episode once", () => {
    const picks = mapped(packs.S4_ONCE, 4, 19, () => four);
    expect(picks.map((p) => p?.index)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 13]);
    expect(picks[1]?.episodes).toEqual([1, 2]);
  });

  it("reads 507 as season 5 only where the pack agrees", () => {
    const picks = mapped(packs.S5_MIXED, 5, 17);
    expect(picks.map((p) => p?.index)).toEqual(packs.S5_MIXED.files.map((_, i) => i));
    const other = files(["Show 506.mkv", "Show 507.mkv", "Show 12.mkv"]);
    expect(pickEpisodeFile(other, ask(5, 7))).toBeNull();
  });

  it("counts bare numbers in the folder of their season", () => {
    expect(mapped(packs.BARE_FOLDERS, 5, 26).map((p) => p?.index)).toEqual(Array.from({ length: 26 }, (_, i) => 14 + i));
    expect(mapped(packs.BARE_FOLDERS, 4, 14).map((p) => p?.index)).toEqual(Array.from({ length: 14 }, (_, i) => i));
    expect(pickEpisodeFile(files(packs.BARE_FOLDERS.files), ask(3, 1))).toBeNull();
    // The same names without their folders: nothing says which season.
    const flat = packs.BARE_FOLDERS.files.map((f) => f.split("/").pop()!);
    expect(pickEpisodeFile(files(flat), ask(5, 7))).toBeNull();
  });

  it("is not fooled by the year and the picture size", () => {
    const picks = mapped(packs.LONG_SHOW, 20, 26);
    expect(picks.map((p) => p?.index)).toEqual(packs.LONG_SHOW.files.map((_, i) => i));
  });

  it("counts an anime from its first episode", () => {
    const second = mapped(packs.ANIME_ABSOLUTE, 2, 12, (e) => ({ absolute: 25 + e, entryEpisode: e }));
    expect(second[0]?.name).toBe("[Group] Attack on Titan - 26.mkv");
    expect(second[11]?.name).toBe("[Group] Attack on Titan - 37.mkv");
    const first = mapped(packs.ANIME_ABSOLUTE, 1, 25);
    expect(first[4]?.name).toBe("[Group] Attack on Titan - 05.mkv");
    expect(distinct(first) && distinct(second)).toBe(true);
    const kaisen = mapped(packs.ANIME_SECOND, 2, 23, (e) => ({ absolute: 24 + e, entryEpisode: e }));
    expect(kaisen.map((p) => p?.index)).toEqual(packs.ANIME_SECOND.files.map((_, i) => i));
  });

  it("answers nothing, and never the largest file, for an episode the pack does not say", () => {
    const list = [
      { name: "Show.S01E01E02.mkv", size: 3e9 },
      { name: "Show.S01E03.mkv", size: 1e9 },
      { name: "random words.mkv", size: 5e9 },
    ];
    expect(pickEpisodeFile(list, ask(1, 4))).toBeNull();
    expect(pickEpisodeFile(list, ask(1, 3))?.index).toBe(1);
    expect(pickEpisodeFile(list, ask(2, 1))).toBeNull();
  });

  it("asks whether the file the addon means is that episode", () => {
    const list = files(["Show.S01E01.mkv", "Show.S01E02.mkv", "Show.S01E03.mkv"]);
    // An index in another order.
    expect(pickEpisodeFile(list, ask(1, 2), { fileIdx: 0 })?.index).toBe(1);
    const dumb = files(["aaa.mkv", "bbb.mkv", "ccc.mkv"]);
    expect(pickEpisodeFile(dumb, ask(1, 2), { fileIdx: 1 })).toMatchObject({ index: 1, how: "addon" });
    expect(pickEpisodeFile(dumb, ask(1, 2, { filename: "ccc.mkv" }))).toMatchObject({ index: 2, how: "addon" });
    expect(pickEpisodeFile(dumb, ask(1, 2))).toBeNull();
    const seasons = files(["A/Season 1/01 x.mkv", "A/Season 2/01 x.mkv"]);
    expect(pickEpisodeFile(seasons, ask(2, 1, { filename: "01 x.mkv" }))?.index).toBe(1);
  });

  it("passes over samples, specials and openings with the same number", () => {
    const list = [
      { name: "Show/Sample/Show.S01E01.sample.mkv", size: 9e9 },
      { name: "Show/Show.S01E01.mkv", size: 1e9 },
      { name: "Show/Extras/NCOP1.mkv", size: 1e8 },
    ];
    expect(pickEpisodeFile(list, ask(1, 1))?.index).toBe(1);
    // "Special" is a word of the show's own name here.
    expect(pickEpisodeFile(files(["Law & Order Special Victims Unit - Missing.mkv"]), ask(20, 17))?.how).toBe("only");
  });

  it("turns down a file whose name is another episode's when the right one is not there", () => {
    const list = files(["The.Office.S05E02.Weight.Loss.Part.2.mkv"]);
    expect(pickEpisodeFile(list, ask(5, 2, five))).toBeNull();
    expect(pickEpisodeFile(list, ask(5, 2))?.index).toBe(0);
  });

  it("keeps a film on the file the addon means, else the largest", () => {
    const list = [
      { name: "Film/extras.mkv", size: 1e8 },
      { name: "Film/Film.2019.mkv", size: 5e9 },
      { name: "Film/readme.txt", size: 9e9 },
    ];
    expect(pickFilmFile(list)).toBe(1);
    expect(pickFilmFile(list, { fileIdx: 0 })).toBe(0);
    expect(pickFilmFile(list, { fileIdx: 0, filename: "Film.2019.mkv" })).toBe(1);
    expect(pickFilmFile([])).toBe(-1);
  });

  it("numbers the files of a season to save", () => {
    expect(packEpisodes(files(packs.S5_MIXED.files), 5, packs.S5_MIXED.pack)).toEqual(
      packs.S5_MIXED.files.map((_, i) => i + 1),
    );
    expect(packEpisodes(files(packs.BARE_FOLDERS.files), 5).slice(12, 17)).toEqual([null, null, 1, 2, 3]);
    expect(packEpisodes(files(["a.mkv", "b.mkv"]), 1)).toEqual([null, null]);
  });
});

/** The same show in the ways packs name their files. */
const STYLES: Array<[string, (s: number, e: number) => string]> = [
  ["S05E07", (s, e) => `Show.S${String(s).padStart(2, "0")}E${String(e).padStart(2, "0")}.2019.1080p.WEB.x264-GRP.mkv`],
  ["5x07", (s, e) => `Show - ${s}x${String(e).padStart(2, "0")} - A name (720p).mkv`],
  ["Season 5 Episode 7", (s, e) => `Show Season ${s} Episode ${e} 1920x1080 h265 10bit.mkv`],
  ["[5.07]", (s, e) => `[${s}.${String(e).padStart(2, "0")}] A name DD5.1.avi`],
  ["507", (s, e) => `show.${s}${String(e).padStart(2, "0")}.hdtv-lol.avi`],
  ["folder and number", (s, e) => `Show/Season ${s}/${String(e).padStart(2, "0")} - A name.mkv`],
  ["folder and Ep", (s, e) => `Show S0${s} 1080p/Ep${e} [ABCDEF12].mkv`],
  ["dash", (s, e) => `Show/Season ${s}/[Grp] Show - ${String(e).padStart(2, "0")} [1080p][ABCDEF12].mkv`],
];

describe("no episode ever gets the file of another", () => {
  it.each(STYLES)("%s", (_, name) => {
    for (const season of [1, 2, 5, 9]) {
      for (const count of [1, 2, 8, 13, 26]) {
        const names = Array.from({ length: count }, (_, i) => name(season, i + 1));
        // Not in order, as torrents list them.
        const order = names.map((_, i) => i).sort((a, b) => ((a * 7) % count) - ((b * 7) % count) || a - b);
        const list = files(order.map((i) => names[i]));
        for (let e = 1; e <= count + 2; e++) {
          const pick = pickEpisodeFile(list, ask(season, e));
          if (e <= count) expect(pick && order[pick.index] + 1).toBe(e);
          else if (count > 1) expect(pick).toBeNull();
        }
        const other = count > 1 ? pickEpisodeFile(list, ask(season + 1, 1)) : null;
        expect(other).toBeNull();
      }
    }
  });
});

describe("the episodes a file holds", () => {
  it("puts numbers of the whole show into those of the season", () => {
    const name = parseEpisodeName("[Grp] Show - 26-27 [1080p].mkv");
    expect(episodesHeld(name, ask(2, 1, { absolute: 26 }))).toEqual([1, 2]);
    expect(episodesHeld(name, ask(2, 2, { absolute: 27 }))).toEqual([1, 2]);
  });
  it("is one for a name that says one", () => {
    expect(episodesHeld(parseEpisodeName("Show.S01E03.mkv"), ask(1, 3))).toEqual([3]);
  });
});
