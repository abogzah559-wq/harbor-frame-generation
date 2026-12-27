// Packs made at random, always the same ones: an episode gets its own file or none, whatever
// the show is called, however the files are named, sorted and sized.
import { expect, it } from "vitest";
import { isVideoName, packEpisodes, pickEpisodeFile, type EpisodeHint } from "./episode-file";

/** Numbers that look random and are the same in every run. */
function dice(seed: number) {
  let at = seed;
  const next = () => ((at = (at * 1664525 + 1013904223) >>> 0) >>> 8) / 2 ** 24;
  return {
    upTo: (n: number) => Math.floor(next() * n),
    one: <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    chance: (p: number) => next() < p,
  };
}
type Dice = ReturnType<typeof dice>;
/** For a change of the rules more of them are worth the wait: 700 take a minute. */
const SEEDS = 40;

const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const SHOWS = ["The Office US", "24", "The 100", "9-1-1", "1883", "Room 104", "Mr Robot", "Babylon 5", "Dark", "Law & Order Special Victims Unit", "Mob Psycho 100", "86", "The 4400", "Space 1999", "S.W.A.T", "Kaiju No 8"];
const WORDS = ["Night", "Water", "Glass", "Homecoming", "Fire", "Letters", "Seven", "Company", "Winter", "Paper", "Station", "Gold", "Return", "Salt", "Mirror"];
const TAGS = ["1080p WEB-DL DD5.1 H.264-GRP", "720p HDTV x264-LOL", "2160p DSNP WEB-DL DDP5.1 Atmos HDR HEVC-X", "1920x1080 10bit x265", "480p DVDRip XviD", "BluRay 1080p DTS-HD MA 7.1 AVC", ""];

type Make = { show: string; season: number; episode: number; title: string; tag: string; year: string };
/** Ways to name a file that say the season, themselves or by their folder. */
const STYLES: Array<[string, (m: Make) => string]> = [
  ["S05E07", (m) => `${m.show} S${pad(m.season)}E${pad(m.episode)} ${m.year}${m.title} ${m.tag}`],
  ["- S05E07 -", (m) => `${m.show} - S${pad(m.season)}E${pad(m.episode)} - ${m.title} (${m.tag})`],
  ["s5e7", (m) => `${m.show} s${m.season}e${m.episode} ${m.tag}`.toLowerCase()],
  ["5x07", (m) => `${m.show} - ${m.season}x${pad(m.episode)} - ${m.title}`],
  ["Season 5 Episode 7", (m) => `${m.show} Season ${m.season} Episode ${m.episode} - ${m.title} ${m.tag}`],
  ["S05 E07", (m) => `${m.show} S${pad(m.season)} E${pad(m.episode)} ${m.title}`],
  ["Temporada", (m) => `${m.show} Temporada ${m.season} Capitulo ${m.episode} ${m.tag}`],
  ["[5.07]", (m) => `[${m.season}.${pad(m.episode)}] ${m.title}`],
  ["folder, number", (m) => `Season ${m.season}/${pad(m.episode)} - ${m.title}`],
  ["folder, Ep", (m) => `Season ${pad(m.season)} ${m.tag}/Ep${pad(m.episode)} ${m.title}`],
  ["folder, dash", (m) => `${m.show} S${m.season}/[Grp] ${m.show} - ${pad(m.episode)} [1080p][${(m.episode * 7919 + 268435456).toString(16).slice(0, 8)}]`],
];

function pack(d: Dice, style: (m: Make) => string, seasons: Array<{ season: number; count: number }>) {
  const show = d.one(SHOWS);
  const [tag, dots, root] = [d.one(TAGS), d.chance(0.4), d.chance(0.5)];
  const year = d.chance(0.3) ? `${1990 + d.upTo(36)} ` : "";
  const made = seasons.flatMap(({ season, count }) =>
    Array.from({ length: count }, (_, i) => {
      const title = `${d.one(WORDS)} ${d.one(WORDS)}`;
      const path = style({ show, season, episode: i + 1, title, tag, year }).trim();
      const name = dots ? path.split("/").map((p) => p.replace(/ /g, ".")).join("/") : path;
      return { season, episode: i + 1, name: `${root ? `${show} Complete ${tag}/` : ""}${name}.mkv`, size: 2e8 + d.upTo(9e8) };
    }),
  );
  const extra = d.chance(0.4) ? [{ season: -1, episode: -1, name: `${root ? `${show} Complete ${tag}/` : ""}Extras/${show} Bloopers.mkv`, size: 9e9 }] : [];
  const all = [...made, ...extra];
  for (let i = all.length - 1; i > 0; i--) {
    const k = d.upTo(i + 1);
    [all[i], all[k]] = [all[k], all[i]];
  }
  return { show, all };
}

it.each(STYLES)("%s: every episode gets its own file, and one that is not there gets none", (_, style) => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const d = dice(seed * 7919);
    const first = 1 + d.upTo(8);
    const seasons = (d.chance(0.5) ? [first] : [first, first + 1]).map((season) => ({ season, count: 2 + d.upTo(28) }));
    const { all } = pack(d, style, seasons);
    const shown = all.map((f) => f.name).join("\n");
    let before = first === 1 ? 0 : 5 + d.upTo(60);
    // The sites of anime have an entry for every season, or for all of them together.
    const anime = d.chance(0.5);
    for (const { season, count } of seasons) {
      const chosen = Array.from({ length: count + 2 }, (_, i) => {
        const hint: EpisodeHint = {
          season,
          episode: i + 1,
          absolute: anime || d.chance(0.5) ? before + i + 1 : null,
          entryEpisode: anime ? i + 1 : null,
        };
        // The index of another list is not believed over a name.
        const pick = pickEpisodeFile(all, hint, { fileIdx: d.chance(0.3) ? d.upTo(all.length) : null });
        return pick ? all[pick.index] : null;
      });
      chosen.slice(0, count).forEach((f, i) => expect(f && [f.season, f.episode], `S${season}E${i + 1} of\n${shown}`).toEqual([season, i + 1]));
      expect(chosen.slice(count), shown).toEqual([null, null]);
      expect(packEpisodes(all, season)).toEqual(all.map((f) => (f.season === season ? f.episode : null)));
      before += count;
    }
    expect(pickEpisodeFile(all, { season: first + 4, episode: 1 }), shown).toBeNull();
  }
});

/** Ways that say a number only: which season it is of is for the others to tell. */
const BARE: Array<[string, (show: string, n: number) => string]> = [
  ["[Grp] Show - 07 [1080p]", (show, n) => `[Grp] ${show} - ${pad(n)} [1080p]`],
  ["Show 007", (show, n) => `${show} ${pad(n, 3)}`],
  ["Show Ep07", (show, n) => `${show} Ep${pad(n)}`],
  ["[Grp] Show [07][1080p]", (show, n) => `[Grp] ${show} [${pad(n)}][1080p]`],
];

it.each(BARE)("%s: never the file of another episode, and the one after it once one has played", (_, name) => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const d = dice(seed * 104729);
    // A number of its own in the name of the show is one more thing to mistake.
    const show = d.one(SHOWS);
    const firsts = 10 + d.upTo(20);
    const seconds = 10 + d.upTo(20);
    const whole = Array.from({ length: firsts + seconds }, (_, i) => ({ name: `${name(show, i + 1)}.mkv`, size: 2e8 + d.upTo(9e8) }));
    const entry = d.chance(0.5);
    let played: string | null = null;
    for (let e = 1; e <= seconds; e++) {
      const hint: EpisodeHint = { season: 2, episode: e, absolute: firsts + e, entryEpisode: entry ? e : null };
      const alone = pickEpisodeFile(whole, hint);
      if (alone) expect(whole[alone.index].name, `S2E${e} after ${firsts}`).toBe(whole[firsts + e - 1].name);
      const after = played ? { name: played, by: 1 } : null;
      const pick = pickEpisodeFile(whole, { ...hint, after }, { fileIdx: played ? null : firsts });
      expect(pick && whole[pick.index].name).toBe(whole[firsts + e - 1].name);
      played = whole[pick!.index].name;
    }
    // The first season on its own: it does not start again when it is over.
    const one = whole.slice(0, firsts);
    const over = pickEpisodeFile(one, { season: 2, episode: 1, absolute: firsts + 1, entryEpisode: null, after: null });
    expect(over).toBeNull();
    one.forEach((_, i) => expect(pickEpisodeFile(one, { season: 1, episode: i + 1, absolute: i + 1 })?.index).toBe(i));
  }
});

it("has names of videos only", () => {
  expect(isVideoName(`${STYLES[0][1]({ show: "24", season: 1, episode: 1, title: "x", tag: "", year: "" })}.mkv`)).toBe(true);
});
