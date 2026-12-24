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
const CHANGED = [
  "uiScale", // follows the size of the screen
  "letterboxd", // no `mode` any more: Harbor no longer signs in with the password
];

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
