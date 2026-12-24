import { beforeEach, expect, it, vi } from "vitest";

const KEY = "harbor.player.chrome.profiles.v1";
const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.resetModules();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: () => null,
    length: 0,
  });
});

const save = (theme: string, config: object) =>
  data.set(KEY, JSON.stringify({ profiles: [{ id: "a", name: "mine", themeId: theme, config, createdAt: 1, modifiedAt: 1 }], active: { [theme]: "a" } }));
const NEW = ["seek-back", "seek-forward", "time-end"];

it("an older Stremio layout looks the same: what nothing drew stays out of sight", async () => {
  save("stremio", { controls: [{ id: "seek-back", slot: "bottom-center", order: 1 }, { id: "pip", slot: "top-left", order: 1 }] });
  const { readPlayerChromeConfig } = await import("./player-chrome");
  const read = readPlayerChromeConfig("stremio");
  for (const id of NEW) expect(read.controls.find((c) => c.id === id)?.hidden).toBe(true);
  expect(read.controls.find((c) => c.id === "pip")).toMatchObject({ slot: "top-left" });
});

it("and once shown, they stay shown", async () => {
  save("stremio", { rev: 2, controls: NEW.map((id, order) => ({ id, slot: "bottom-center", order })) });
  const { readPlayerChromeConfig } = await import("./player-chrome");
  for (const id of NEW) expect(readPlayerChromeConfig("stremio").controls.find((c) => c.id === id)?.hidden).toBeFalsy();
});

it("the other layout is left as it is", async () => {
  save("default", { controls: [{ id: "seek-back", slot: "bottom-left", order: 1 }] });
  const { readPlayerChromeConfig } = await import("./player-chrome");
  expect(readPlayerChromeConfig("default").controls.find((c) => c.id === "seek-back")?.hidden).toBeFalsy();
});

it("a damaged layout does not take the bar away", async () => {
  const { DEFAULT_STREMIO_CONFIG, readPlayerChromeConfig } = await import("./player-chrome");
  for (const bad of ["{", "null", "[]", '{"profiles":{}}', '{"profiles":[null,{"id":"a","name":"x","config":7}],"active":{"stremio":"a"}}', '{"profiles":[{"id":"a","name":"x","themeId":"stremio","config":{"controls":{"a":1},"panels":3,"options":"no","customIcons":[1]}}],"active":{"stremio":"a"}}']) {
    data.set(KEY, bad);
    const got = readPlayerChromeConfig("stremio");
    expect([bad, got.controls.length]).toEqual([bad, DEFAULT_STREMIO_CONFIG.controls.length]);
    expect(got.options.volumeStyle).toBe("slider");
  }
});

it("every control of the bar is in both layouts", async () => {
  const { CONTROL_META, DEFAULT_DEFAULT_CONFIG, DEFAULT_STREMIO_CONFIG } = await import("./player-chrome");
  const ids = Object.keys(CONTROL_META).sort();
  const of = (c: { controls: readonly { id: string }[] }) => c.controls.map((x) => x.id).sort();
  expect(of(DEFAULT_STREMIO_CONFIG).filter((id) => !ids.includes(id))).toEqual([]);
  expect(ids.filter((id) => !of(DEFAULT_DEFAULT_CONFIG).includes(id) && !of(DEFAULT_STREMIO_CONFIG).includes(id))).toEqual([]);
});

const at = (config: { controls: readonly { id: string; slot: string; order: number }[] }, slot: string) =>
  config.controls.filter((c) => c.slot === slot).sort((a, b) => a.order - b.order).map((c) => c.id);
const OLD_TOP = {
  default: [
    { id: "back", slot: "top-left", order: 0 },
    { id: "title-info", slot: "top-left", order: 10 },
    { id: "window-controls", slot: "top-right", order: 100 },
  ],
  stremio: [
    { id: "back", slot: "top-left", order: 0 },
    { id: "title-info", slot: "top-left", order: 10 },
    { id: "fullscreen", slot: "top-right", order: 0 },
    { id: "window-controls", slot: "top-right", order: 100 },
  ],
};

it.each(["default", "stremio"] as const)("%s: a saved layout with the old top row gets the new corners", async (theme) => {
  save(theme, { rev: 2, controls: [...OLD_TOP[theme], { id: "pip", slot: "bottom-left", order: 3 }] });
  const { DEFAULT_DEFAULT_CONFIG, DEFAULT_STREMIO_CONFIG, readPlayerChromeConfig } = await import("./player-chrome");
  const read = readPlayerChromeConfig(theme);
  const fresh = theme === "default" ? DEFAULT_DEFAULT_CONFIG : DEFAULT_STREMIO_CONFIG;
  for (const slot of ["top-left", "top-right"]) expect(at(read, slot)).toEqual(at(fresh, slot));
  expect(at(read, "top-right").at(-1)).toBe("back");
  expect(at(read, "top-left")[0]).toBe("window-controls");
  expect(read.controls.find((c) => c.id === "pip")).toMatchObject({ slot: "bottom-left", order: 3 });
});

it("a top row the viewer arranged stays, and so does the old order once chosen again", async () => {
  const { readPlayerChromeConfig } = await import("./player-chrome");
  save("default", { controls: [...OLD_TOP.default, { id: "pip", slot: "top-right", order: 1 }] });
  expect(at(readPlayerChromeConfig("default"), "top-left")).toEqual(["back", "title-info"]);
  save("default", { rev: 3, controls: OLD_TOP.default });
  expect(at(readPlayerChromeConfig("default"), "top-left")).toEqual(["back", "title-info"]);
});
