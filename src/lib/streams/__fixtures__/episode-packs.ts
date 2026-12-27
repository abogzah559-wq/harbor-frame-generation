/** Lists of files as real packs have them, to test which file an episode gets. */
export type Pack = { pack: string; files: string[] };

const office = (lines: string) =>
  lines
    .trim()
    .split("\n")
    .map((l) => l.trim());

/** Season 5 as the list of the show has it: 26 episodes, the long ones counted once. */
export const OFFICE_5 = [
  "Weight Loss", "Business Ethics", "Baby Shower", "Crime Aid", "Employee Transfer", "Customer Survey",
  "Business Trip", "Frame Toby", "The Surplus", "Moroccan Christmas", "The Duel", "Prince Family Paper",
  "Stress Relief", "Lecture Circuit (1)", "Lecture Circuit (2)", "Blood Drive", "Golden Ticket", "New Boss",
  "Two Weeks", "Dream Team", "The Michael Scott Paper Company", "Heavy Competition", "Broke", "Casual Friday",
  "Cafe Disco", "Company Picnic",
];

/** Season 4 there: 19 episodes, the long ones counted twice. */
export const OFFICE_4 = [
  "Fun Run (1)", "Fun Run (2)", "Dunder Mifflin Infinity (1)", "Dunder Mifflin Infinity (2)", "Launch Party (1)",
  "Launch Party (2)", "Money (1)", "Money (2)", "Local Ad", "Branch Wars", "Survivor Man", "The Deposition",
  "Dinner Party", "The Chair Model", "Night Out", "Did I Stutter?", "Job Fair", "Goodbye, Toby (1)",
  "Goodbye, Toby (2)",
];

export const titled = (list: string[]) => list.map((title, i) => ({ episode: i + 1, title }));

/** Counted as the list: 26 files. */
export const S5_AS_LISTED: Pack = {
  pack: "The.Office.US.S05.1080p.BluRay.x264-decibeL",
  files: OFFICE_5.map(
    (t, i) =>
      `The.Office.S05E${String(i + 1).padStart(2, "0")}.${t.replace("(1)", "Part.1").replace("(2)", "Part.2").replace(/ /g, ".")}.BluRay.1080p.x264.AC3-decibeL.mkv`,
  ),
};

/** Counted as on the discs: two doubles, and a number or two ahead of the list after them. */
export const S5_DISC: Pack = {
  pack: "The.Office.US.SEASON.05.S05.COMPLETE.720p.BrRip.2CH.x265.HEVC-PSA",
  files: office(`
    The.Office.US.S05E01E02.Weight.Loss.Part.1-Part.2.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E03.Business.Ethics.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E04.Baby.Shower.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E05.Crime.Aid.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E06.Employee.Transfer.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E07.Customer.Survey.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E08.Business.Trip.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E09.Frame.Toby.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E10.The.Surplus.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E11.Moroccan.Christmas.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E12.The.Duel.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E13.Prince.Family.Paper.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E14E15.Stress.Relief.Part.1-Part.2.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E16.Lecture.Circuit.Part.1.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E17.Lecture.Circuit.Part.2.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E18.Blood.Drive.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E19.Golden.Ticket.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E20.New.Boss.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E21.Two.Weeks.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E22.Dream.Team.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E23.The.Michael.Scott.Paper.Company.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E24.Heavy.Competition.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E25.Broke.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E26.Casual.Friday.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E27.Cafe.Disco.720p.BrRip.2CH.x265.HEVC-PSA.mkv
    The.Office.US.S05E28.Company.Picnic.720p.BrRip.2CH.x265.HEVC-PSA.mkv
  `),
};

/** Season 4 with five doubles. */
export const S4_DOUBLES: Pack = {
  pack: "The.Office.US.S04.1080p.BluRay.x264-BTN[rartv]",
  files: office(`
    The.Office.US.S04E01E02.Fun.Run.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E03E04.Dunder.Mifflin.Infinity.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E05E06.Launch.Party.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E07E08.Money.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E09.Local.Ad.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E10.Branch.Wars.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E11.Survivor.Man.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E12.The.Deposition.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E13.Dinner.Party.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E14.The.Chair.Model.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E15.Night.Out.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E16.Did.I.Stutter.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E17.Job.Fair.1080p.BluRay.DDP5.1.x264-BTN.mkv
    The.Office.US.S04E18E19.Goodbye.Toby.1080p.BluRay.DDP5.1.x264-BTN.mkv
  `),
};

/** Season 4 with every long episode counted once: 14 files, no doubles. */
export const S4_ONCE: Pack = {
  pack: "The Office Season 4 DvDrip",
  files: office(`
    The Office [401] Fun Run.avi
    The Office [402] Dunder Mifflin Infinity.avi
    The Office [403] Launch Party.avi
    The Office [404] Money.avi
    The Office [405] Local Ad.avi
    The Office [406] Branch Wars.avi
    The Office [407] Survivor Man.avi
    The Office [408] The Deposition.avi
    The Office [409] Dinner Party.avi
    The Office [410] The Chair Model.avi
    The Office [411] Night Out.avi
    The Office [412] Did I Stutter.avi
    The Office [413] Job Fair.avi
    The Office [414] Goodbye, Toby.avi
  `),
};

/** Some names say S05E08 and some 508. */
export const S5_MIXED: Pack = {
  pack: "The Office Season 5 Complete [HDTV][XVID] [USA]",
  files: office(`
    the.office.s05e01.hdtv.xvid-notv.avi
    the.office.502.hdtv-lol.avi
    The.Office.S05E03.HDTV.XviD-LOL.avi
    The.Office.S05E04.HDTV.XviD-LOL.avi
    the.office.s05e05.hdtv.xvid-xor.avi
    the.office.506.hdtv-lol.avi
    the.office.507.hdtv-lol.avi
    the.office.us.508.hdtv.xvid-lol.avi
    The.Office.S05E09.HDTV.XviD-LOL.avi
    The.Office.S05E10.HDTV.XviD-LOL.avi
    The.Office.S05E11.HDTV.XviD-LOL.avi
    the.office.512.hdtv-lol.avi
    the.office.s05e13.hdtv.xvid-2hd.avi
    the.office.s05e14.hdtv.xvid-2hd.avi
    the.office.515.hdtv-lol.avi
    the.office.516.hdtv-lol.avi
    The.Office.S05E17.HDTV.XviD-LOL.avi
  `),
};

const pad = (n: number, to = 2) => String(n).padStart(to, "0");
const each = (from: number, to: number, name: (n: number) => string) =>
  Array.from({ length: to - from + 1 }, (_, i) => name(from + i));

/** Only a number, in the folder of its season: seasons 4 and 5. */
export const BARE_FOLDERS: Pack = {
  pack: "The Office US Complete Show Seasons 1-9",
  files: [
    ...each(1, 14, (n) => `The Office US Complete Show Seasons 1-9/Season 4/${pad(n)}.avi`),
    ...each(1, 26, (n) => `The Office US Complete Show Seasons 1-9/Season 5/${pad(n)}.avi`),
  ],
};

/** The year of the series and the picture size stand after the number. */
export const LONG_SHOW: Pack = {
  pack: "Law.And.Order.SVU.S20.1080p.WEB",
  files: each(1, 26, (n) => `Law.And.Order.SVU.S20E${pad(n)}.2019.1080p.WEB.H264-GROUP.mkv`),
};

/** Counted from the first episode of the show: season 2 starts at 26. */
export const ANIME_ABSOLUTE: Pack = {
  pack: "[Group] Attack on Titan (Complete Collection)",
  files: [
    ...each(1, 8, (n) => `[Group] Attack on Titan OAD - ${pad(n)}.mkv`),
    ...each(1, 59, (n) => `[Group] Attack on Titan - ${pad(n)}.mkv`),
  ],
};

/** A season of an anime that goes on from the one before it. */
export const ANIME_SECOND: Pack = {
  pack: "[SubsPlease] Jujutsu Kaisen (25-47) (1080p) [Batch]",
  files: each(25, 47, (n) => `[SubsPlease] Jujutsu Kaisen - ${pad(n)}v2 (1080p) [81BBB3F0].mkv`),
};
