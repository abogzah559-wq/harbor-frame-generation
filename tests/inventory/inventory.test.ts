import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript, also run on its own
import { collect } from "./collect.mjs";

type Inventory = {
  settings: Record<string, string>;
  hotkeys: Record<string, string>;
  views: string[];
  commands: string[];
};

const before: Inventory = JSON.parse(readFileSync(new URL("./boost-13.json", import.meta.url), "utf8"));
const now: Inventory = collect(new URL("../..", import.meta.url).pathname);

/** Commands that were replaced, and by what. */
const REPLACED: Record<string, string> = {
  boost_gpu_usage: "boost_sample",
};

/** Defaults that were changed on purpose. */
const CHANGED = ["uiScale"]; // follows the size of the screen

/** Parts of a setting that went on purpose: Harbor uses letterboxd.com for
 *  reviews alone, and lists come from an address of one's own. */
const GONE = {
  letterboxd: [
    'mode: "public", ',
    'encodedConfig: "", ',
    ', selectedCatalogs: ["letterboxd-watchlist", "letterboxd-liked", "letterboxd-popular", "letterboxd-top250"]',
    ", hiddenCatalogs: []",
    ", catalogOrder: []",
    ", showRatingsOnPosters: true",
    ", listRefs: []",
  ],
};
for (const part of GONE.letterboxd) before.settings.letterboxd = before.settings.letterboxd.replace(part, "");

const missing = (a: string[], b: string[]) => a.filter((x) => !b.includes(x));

describe("nothing boost-13 offered is gone", () => {
  it("settings", () => {
    expect(missing(Object.keys(before.settings), Object.keys(now.settings))).toEqual([]);
  });
  it("defaults", () => {
    const changed = Object.keys(before.settings).filter((k) => k in now.settings && now.settings[k] !== before.settings[k]);
    expect(changed).toEqual(CHANGED);
  });
  it("every setting has a default", () => {
    expect(Object.keys(now.settings).filter((k) => now.settings[k] == null)).toEqual([]);
  });
  it("shortcuts", () => {
    expect(missing(Object.keys(before.hotkeys), Object.keys(now.hotkeys))).toEqual([]);
  });
  it("pages", () => {
    expect(missing(before.views, now.views)).toEqual([]);
  });
  it("commands", () => {
    const gone = missing(before.commands, now.commands);
    expect(gone).toEqual(Object.keys(REPLACED));
    expect(missing(Object.values(REPLACED), now.commands)).toEqual([]);
  });
});
