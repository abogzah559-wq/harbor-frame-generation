import { describe, expect, it } from "vitest";
import recorded from "./__fixtures__/anime-families.json";
import { arrange, family, type Link, type Placed, type Relation, type Work, type WorkFormat } from "./anime-franchise";

// What AniList says of each work, with the seasons of TheTVDB: id, format, names,
// episodes, minutes, first day, show and season at TheTVDB, relations.
type Row = [number, string | null, string | null, string | null, number | null, number | null, string | null, number | null, number | null, string];

function load(name: keyof typeof recorded) {
  const rows = recorded[name] as unknown as Row[];
  const works = new Map(
    rows.map(([id, format, english, romaji, episodes, minutes, date, tvdb, tvdbSeason]): [number, Work] => [
      id,
      {
        id,
        format: format as WorkFormat | null,
        english: english ?? undefined,
        romaji: romaji ?? undefined,
        episodes: episodes ?? undefined,
        minutes: minutes ?? undefined,
        date: date ?? undefined,
        tvdb: tvdb ?? undefined,
        tvdbSeason: tvdbSeason ?? undefined,
      },
    ]),
  );
  const links = new Map(
    rows.map((r): [number, Link[]] => [
      r[0],
      r[9].split(", ").filter(Boolean).map((l) => ({ relation: l.split(" ")[0] as Relation, to: Number(l.split(" ")[1]) })),
    ]),
  );
  return { works, linksOf: (id: number) => links.get(id) };
}

const label = ({ place }: Placed) =>
  place.kind === "season" ? `${place.season}${place.part ? `.${place.part}` : ""}${place.final ? " last" : ""}` : place.kind;
const all = (name: keyof typeof recorded, root: number) => {
  const { works, linksOf } = load(name);
  return arrange(root, works, linksOf);
};
const seasons = (name: keyof typeof recorded, root: number) =>
  all(name, root).filter((p) => p.place.kind === "season").map((p) => [label(p), p.work.id]);
const others = (name: keyof typeof recorded, root: number, kind: string) =>
  all(name, root).filter((p) => p.place.kind === kind).map((p) => p.work.english ?? p.work.romaji);

const TITAN = [["1", 16498], ["2", 20958], ["3.1", 99147], ["3.2", 104578], ["4.1 last", 110277], ["4.2 last", 131681], ["4.3 last", 146984], ["4.4 last", 162314]];

describe("the seasons of an anime", () => {
  it("are those of the story, its OVAs stand apart", () => {
    expect(seasons("Attack on Titan", 16498)).toEqual(TITAN);
    expect(others("Attack on Titan", 16498, "ova")).toEqual(["Attack on Titan OVA", "Attack on Titan: No Regrets", "Attack on Titan: Lost Girls"]);
  });

  it("are the same from whichever entry the page was opened", () => {
    for (const root of [99147, 110277, 162314, 18397, 20811]) expect(seasons("Attack on Titan", root)).toEqual(TITAN);
    const slayer = seasons("Demon Slayer", 101922);
    for (const root of [112151, 145139, 178788]) expect(seasons("Demon Slayer", root)).toEqual(slayer);
  });

  it("go on over a film, which is not one", () => {
    expect(seasons("Demon Slayer", 101922)).toEqual([["1", 101922], ["2", 129874], ["3", 142329], ["4", 145139], ["5", 166240]]);
    expect(others("Demon Slayer", 101922, "movie")).toHaveLength(4);
    expect(seasons("Slime", 101280).map(([l]) => l)).toEqual(["1", "2.1", "2.2", "3", "4.1", "4.2", "4.3"]);
  });

  it("follow the titles where TheTVDB counts otherwise", () => {
    expect(seasons("Bleach", 269).map(([l]) => l)).toEqual(["1", "2.1", "2.2", "2.3", "2.4"]);
    expect(seasons("Gintama", 918).map(([l]) => l)).toEqual(["1", "2.1", "2.2", "3", "4", "5", "6.1", "6.2"]);
    expect(seasons("Fate/Zero", 10087).map(([l]) => l)).toEqual(["1", "2"]);
  });

  it("have a number without one in the title", () => {
    expect(seasons("JoJo", 14719).map(([l]) => l)).toEqual(["1", "2.1", "2.2", "3", "4", "5.1", "5.2", "6.1", "6.2", "6.3"]);
    expect(seasons("Bakemonogatari", 5081)).toEqual([["1", 5081], ["2", 11597], ["3", 17074], ["4", 21262], ["5", 21745], ["6", 173533]]);
  });

  it("are parts of one season when they are called so", () => {
    expect(seasons("Mushoku Tensei", 108465).map(([l]) => l)).toEqual(["1.1", "1.2", "2.1", "2.2", "3.1", "3.2"]);
  });

  it("do not count the clips shown next to them", () => {
    expect(seasons("Overlord", 20832).map(([l]) => l)).toEqual(["1", "2", "3", "4"]);
    expect(others("Overlord", 20832, "special").filter((n) => n?.includes("Pleiades")).length).toBeGreaterThan(3);
  });
});

describe("what belongs to an anime", () => {
  it("has the other series of the story once each", () => {
    expect(others("Fate/Zero", 10087, "series").slice(0, 3)).toEqual(["Fate/stay night", "Fate/kaleid liner Prisma☆Illya", "Fate/stay night: Unlimited Blade Works"]);
    expect(others("Steins;Gate", 9253, "series")).toEqual(["Steins;Gate 0"]);
  });

  it("has nothing of a series met in one film", () => {
    const names = all("Detective Conan", 235).map((p) => p.work.english);
    expect(names).toContain("Lupin the 3rd Vs Detective Conan");
    expect(names).not.toContain("Lupin the 3rd");
    expect(names).not.toContain("Legendary Brave Swordsman Yaiba");
  });

  it("says whose relations are still to be read", () => {
    const { linksOf } = load("Attack on Titan");
    expect(family(16498, (id) => (id === 16498 ? linksOf(id) : undefined)).unknown).toContain(20958);
    expect(family(16498, linksOf).ids).toHaveLength(15);
  });
});
