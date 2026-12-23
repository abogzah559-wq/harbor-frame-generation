import { expect, it } from "vitest";
import { parseLanguages } from "./parser-language";

it.each([
  ["Film.2019.1080p.[Tam + Tel + Hin].mkv", ["Hindi", "Tamil", "Telugu"]],
  ["Film 2019 Hin-Eng", ["English", "Hindi"]],
  ["Film 2019 Spa/Lat/Eng", ["English", "Spanish", "Spanish (Latin America)"]],
  ["Film.2019.HIN.1080p", ["Hindi"]],
  ["Spider-Man.2002.1080p", []],
  ["Spider-Man ENG 2002", ["English"]],
  ["Dan and Fin in Rom with Chi", []],
  ["Film 2019 9.1 GB", []],
])("%s", (name, want) => {
  expect(parseLanguages(name).filter((l) => l !== "Multi").sort()).toEqual(want);
});
