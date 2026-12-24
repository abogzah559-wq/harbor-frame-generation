import { describe, expect, it } from "vitest";
import { splitSeason } from "./anime-season";

describe("the season in the title of an anime", () => {
  it.each([
    ["Attack on Titan", { base: "Attack on Titan" }],
    ["Attack on Titan Season 2", { base: "Attack on Titan", season: 2 }],
    ["Attack on Titan Season 3 Part 2", { base: "Attack on Titan", season: 3, part: 2 }],
    ["Shingeki no Kyojin Season 3 Part 2", { base: "Shingeki no Kyojin", season: 3, part: 2 }],
    ["Attack on Titan: The Final Season", { base: "Attack on Titan", final: true }],
    ["Attack on Titan Final Season Part 2", { base: "Attack on Titan", final: true, part: 2 }],
    ["Attack on Titan Final Season THE FINAL CHAPTERS Special 1", { base: "Attack on Titan", final: true, subtitle: "THE FINAL CHAPTERS Special 1" }],
    ["Boku no Hero Academia: FINAL SEASON", { base: "Boku no Hero Academia", final: true }],
    ["Boku no Hero Academia 2nd Season", { base: "Boku no Hero Academia", season: 2 }],
    ["Haikyuu!! Second Season", { base: "Haikyuu!!", season: 2 }],
    ["Yahari Ore no Seishun Love Comedy wa Machigatteiru. Season Three", { base: "Yahari Ore no Seishun Love Comedy wa Machigatteiru.", season: 3 }],
    ["Re:ZERO -Starting Life in Another World- Season 2 Part 2", { base: "Re:ZERO -Starting Life in Another World-", season: 2, part: 2 }],
    ["Solo Leveling Season 2 -Arise from the Shadow-", { base: "Solo Leveling", season: 2, subtitle: "Arise from the Shadow" }],
    ["Mushoku Tensei: Jobless Reincarnation Cour 2", { base: "Mushoku Tensei: Jobless Reincarnation", part: 2 }],
    ["Tensei Shitara Slime Datta Ken 2nd Season Part 2", { base: "Tensei Shitara Slime Datta Ken", season: 2, part: 2 }],
    ["Bungo Stray Dogs 2nd Cour", { base: "Bungo Stray Dogs", part: 2 }],
    ["HAIKYU!! TO THE TOP Part 2", { base: "HAIKYU!! TO THE TOP", part: 2 }],
    ["Overlord S2", { base: "Overlord", season: 2 }],
    ["Overlord IV", { base: "Overlord", season: 4 }],
    ["Dungeon ni Deai wo Motomeru no wa Machigatteiru Darou ka V", { base: "Dungeon ni Deai wo Motomeru no wa Machigatteiru Darou ka", season: 5 }],
    ["Sword Art Online II", { base: "Sword Art Online", season: 2 }],
    ["Mob Psycho 100 III", { base: "Mob Psycho 100", season: 3 }],
    ["KONOSUBA -God's blessing on this wonderful world!- 2", { base: "KONOSUBA -God's blessing on this wonderful world!-", season: 2 }],
    ["Junjou Romantica 3", { base: "Junjou Romantica", season: 3 }],
    ["Code Geass: Lelouch of the Rebellion R2", { base: "Code Geass: Lelouch of the Rebellion", season: 2 }],
    ["Kizumonogatari Part 1: Tekketsu", { base: "Kizumonogatari", part: 1, subtitle: "Tekketsu" }],
    ["Shingeki no Kyojin: The Final Season - Kanketsu-hen Kouhen", { base: "Shingeki no Kyojin", final: true, part: 2, subtitle: "Kanketsu-hen" }],
    ["Bleach (TV)", { base: "Bleach" }],
    ["進撃の巨人 Season 3 Part.2", { base: "進撃の巨人", season: 3, part: 2 }],
    ["ワンパンマン 第2期", { base: "ワンパンマン", season: 2 }],
    ["転生したらスライムだった件 第二期 第2部", { base: "転生したらスライムだった件", season: 2, part: 2 }],
    ["無職転生 第2クール", { base: "無職転生", part: 2 }],
    ["オーバーロードⅢ", { base: "オーバーロード", season: 3 }],
    ["オーバーロード Ⅲ", { base: "オーバーロード", season: 3 }],
    ["Boku no Hero Academia ４", { base: "Boku no Hero Academia", season: 4 }],
  ])("%s", (title, parts) => {
    expect(splitSeason(title)).toEqual(parts);
  });

  it.each([
    "Mob Psycho 100",
    "Kaiju No. 8",
    "86 EIGHTY-SIX",
    "Steins;Gate 0",
    "Lupin III",
    "Persona 5",
    "Eyeshield 21",
    "Hunter x Hunter (2011)",
    "Fate/Zero",
    "Gintama.",
    "Demon Slayer: Kimetsu no Yaiba Swordsmith Village Arc",
    "Final Season",
    "Season 2",
    "The Four Seasons",
    "Ranma ½",
    "Tokyo Ghoul:re",
    "Mirai Nikki",
    "Voltes V",
    "Sonic X",
  ])("%s has no season in it", (title) => {
    expect(splitSeason(title)).toEqual({ base: title });
  });
});
