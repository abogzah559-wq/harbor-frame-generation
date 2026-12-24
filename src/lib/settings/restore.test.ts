import { avatarFrom } from "@/lib/avatar-source";
import { beforeEach, describe, expect, it, vi } from "vitest";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});
const { DEFAULT } = await import("./defaults");
const { loadStoredSettings } = await import("./load");
const { CHOICES } = await import("./sanitize");
const { forkToProfile, loadEffective, persistEffective, seedSharedFromLegacy } = await import("./profile-store");
type Settings = typeof DEFAULT;

const KEYS = Object.keys(DEFAULT) as (keyof Settings)[];
const load = (stored: unknown) => {
  data.set("harbor.settings", typeof stored === "string" ? stored : JSON.stringify(stored));
  return loadStoredSettings();
};
/** What a first start saves. */
const saved = () => {
  data.delete("harbor.settings");
  return JSON.parse(JSON.stringify(loadStoredSettings())) as Settings;
};

/** The same kind of value as the default, all the way down. */
function sameShape(value: unknown, like: unknown, path: string): string[] {
  if (like === null) return value === null || typeof value === "string" ? [] : [path];
  if (Array.isArray(like)) return Array.isArray(value) && !value.includes(null) ? [] : [path];
  if (typeof like === "number") return Number.isFinite(value) ? [] : [path];
  if (typeof like !== typeof value) return [path];
  if (typeof like !== "object") return [];
  if (!value || Array.isArray(value)) return [path];
  return Object.entries(like as object).flatMap(([k, v]) => sameShape((value as Record<string, unknown>)[k], v, `${path}.${k}`));
}

const DAMAGE: [string, unknown][] = [
  ["null", null],
  ["a number", 7],
  ["a word", "???"],
  ["an empty text", ""],
  ["a switch", true],
  ["a list", [null, 1, "x", {}]],
  ["a group", { a: null, order: "x", movies: 3 }],
  ["a huge number", 1e308],
];

beforeEach(() => data.clear());

describe("damaged settings", () => {
  for (const [what, bad] of DAMAGE) {
    it(`${what} in one setting leaves every setting usable and the others alone`, () => {
      const good = { ...saved(), posterScale: 1.25, region: "SA", hidePosterTitles: true };
      for (const key of KEYS) {
        const s = load({ ...good, [key]: bad });
        expect(sameShape(s, DEFAULT, key), key).toEqual([]);
        for (const other of ["posterScale", "region", "hidePosterTitles"] as const) {
          if (other !== key) expect(s[other], `${other} after damage to ${key}`).toBe(good[other]);
        }
      }
    });
    it(`${what} in every setting still starts`, () => {
      const s = load(Object.fromEntries(KEYS.map((k) => [k, bad])));
      for (const key of KEYS) expect(sameShape(s[key], DEFAULT[key], key)).toEqual([]);
    });
  }

  it("a file that is no settings at all gives a new start", () => {
    for (const raw of ["{", "null", "[]", "7", '"x"']) expect(load(raw)).toEqual(saved());
  });

  it("an unknown choice falls back to its default", () => {
    const s = load({ ...saved(), episodeLayout: "carousel", mpvHwdec: "maybe" });
    expect(s).toMatchObject({ episodeLayout: DEFAULT.episodeLayout, mpvHwdec: DEFAULT.mpvHwdec });
  });

  it("of Letterboxd only the switch and the name stay", () => {
    const old = { mode: "full", encodedConfig: "old", selectedCatalogs: ["letterboxd-diary"], hiddenCatalogs: [], catalogOrder: [], showRatingsOnPosters: true, listRefs: [{ id: "7", name: "L" }] };
    const kept = { enabled: true, username: "a" };
    expect(load({ ...saved(), letterboxd: { ...old, ...kept } }).letterboxd).toEqual(kept);
  });

  it("numbers come back as numbers, inside what a screen can show", () => {
    const s = load({ ...saved(), subFontSize: "40", uiScale: 0, posterScale: -3, streamCacheMaxGb: 9.6 });
    expect(s).toMatchObject({ subFontSize: 40, uiScale: 0.5, posterScale: 0.4, streamCacheMaxGb: 10 });
  });

  it("the picture of one account stays when an older version saved several", () => {
    expect(load({ ...saved(), useTraktAvatar: true, useMalAvatar: true })).toMatchObject(avatarFrom("trakt"));
  });

  it("a broken entry leaves its list, the good ones stay", () => {
    const list = { id: "a", name: "A", url: "http://a/x.m3u" };
    const s = load({ ...saved(), iptvPlaylists: [null, list, { id: 1 }], hotkeys: { playerMute: "q", playerPip: null } });
    expect(s.iptvPlaylists).toEqual([list]);
    expect(s.hotkeys).toEqual({ playerMute: "q" });
  });
});

describe("settings survive a restart", () => {
  /** A value that is valid and not the default. */
  function other(key: keyof Settings): unknown {
    const v = DEFAULT[key];
    if (typeof v === "boolean") return !v;
    if (typeof v === "number") return key.startsWith("seekB") && key.endsWith("Sec") ? 30 : v === 0.35 || v === 0.6 ? 0.5 : v === 1 ? 0.9 : v + 1;
    if (v === null) return "text";
    return undefined;
  }
  const CHOSEN: Partial<Settings> = {
    ...(Object.fromEntries(KEYS.map((k) => [k, other(k)]).filter(([, v]) => v !== undefined)) as Partial<Settings>),
    ...avatarFrom("mal"), // one account at most gives the picture
    seekForwardStepSec: 60,
    region: "SA",
    preferredSubLangs: ["Arabic", "Japanese"],
    pickerLayout: "condensed",
    streamSort: "harbor",
    heroShadow: 40,
    subFontSize: 55,
    subBorderSize: 3,
    subMarginY: 22,
    homeRows: { ...DEFAULT.homeRows, order: ["b", "a"], renamed: { a: "أ" } },
    mpvTweaks: { gamma: "12" },
    hotkeys: { playerMute: "q" },
  };

  it("also after the very first start", () => {
    data.clear();
    const first = { ...loadStoredSettings(), ...CHOSEN } as Settings;
    persistEffective(first, "default", true);
    const second = loadEffective("default", true);
    expect(second).toMatchObject(CHOSEN);
    persistEffective(second, "default", true);
    expect(loadEffective("default", true)).toEqual(second);
  });

  it("every choice of every list", () => {
    const base = saved();
    for (const [key, choices] of Object.entries(CHOICES)) {
      for (const v of Object.keys(choices)) expect(load({ ...base, [key]: v })).toMatchObject({ [key]: v });
    }
  });

  it("the sources of subtitles: on for older settings, then as chosen", () => {
    const off = { wyzie: true, opensubtitles: false, jimaku: false, addons: false };
    const { _subSourcesV1: _, ...older } = saved() as Settings & { _subSourcesV1?: boolean };
    expect(load({ ...older, subProvidersEnabled: off }).subProvidersEnabled).toMatchObject({ wyzie: false, opensubtitles: true, addons: false });
    expect(load({ ...saved(), subProvidersEnabled: off }).subProvidersEnabled).toMatchObject({ wyzie: false, opensubtitles: false, addons: false });
  });

  it("two profiles keep their own", () => {
    persistEffective({ ...loadStoredSettings(), region: "SA", posterScale: 1.25 }, "default", true);
    seedSharedFromLegacy();
    forkToProfile("p2");
    persistEffective({ ...loadEffective("p2", false), region: "EG", posterScale: 1 }, "p2", false);
    expect(loadEffective("default", true)).toMatchObject({ region: "SA", posterScale: 1.25 });
    expect(loadEffective("p2", false)).toMatchObject({ region: "EG", posterScale: 1 });
  });

  it("a changed default reaches old settings once, and no later choice", () => {
    const old = load({ pickerLayout: "condensed", anilistAutoSync: false });
    expect(old).toMatchObject({ pickerLayout: "stremio", anilistAutoSync: true });
    expect(load({ ...old, pickerLayout: "condensed", anilistAutoSync: false })).toMatchObject({
      pickerLayout: "condensed",
      anilistAutoSync: false,
    });
  });

  it("automatic Arabic that an older version saved as off is on again, once and in every profile", () => {
    const older = JSON.stringify({ aiAutoTranslate: false, region: "SA" });
    const auto = () => [loadEffective("default", true), loadEffective("p2", false)].map((s) => [s.aiAutoTranslate, s.region]);
    data.set("harbor.settings", older);
    seedSharedFromLegacy();
    forkToProfile("p2");
    const stores = [...data.keys()];
    expect(stores).toHaveLength(3);
    // The second time is a backup of that version, put back later.
    for (let i = 0; i < 2; i++) {
      for (const k of stores) data.set(k, older);
      expect(auto()).toEqual([[true, "SA"], [true, "SA"]]);
    }
    persistEffective({ ...loadEffective("p2", false), aiAutoTranslate: false }, "p2", false);
    expect(auto()).toEqual([[true, "SA"], [false, "SA"]]);
  });
});
