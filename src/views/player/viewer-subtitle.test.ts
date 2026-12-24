import { beforeEach, expect, it, vi } from "vitest";
import type { TrackInfo } from "@/lib/player/bridge";
import type { PlayerSrc } from "@/lib/view";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});

/** The page after a new start. */
async function open(stored?: unknown) {
  vi.resetModules();
  if (stored) data.set("harbor.player.prefs.v1", JSON.stringify(stored));
  return { ...(await import("@/lib/player-prefs")), ...(await import("./viewer-subtitle")) };
}
beforeEach(() => data.clear());

it("forgets what older versions kept about subtitles, and nothing else", async () => {
  const old = { a: { subsOff: true, ownSubLang: true, subLang: "eng", audioLang: "jpn", rate: 1.5, subDelaySec: 2, updatedAt: 3 }, b: null };
  // The second time is a backup of that version, put back later.
  for (let i = 0; i < 2; i++) {
    const { readPlayerPrefs, writePlayerPrefs } = await open(old);
    expect(readPlayerPrefs("a")).toEqual({ subLang: "eng", audioLang: "jpn", rate: 1.5, subDelaySec: 2, updatedAt: 3 });
    writePlayerPrefs("a", { subChoice: "off" });
    expect((await open()).readPlayerPrefs("a")).toMatchObject({ subChoice: "off", rate: 1.5 });
  }
});

it("keeps what was pressed for the title", async () => {
  const { chooseSubtitle, readPlayerPrefs } = await open();
  const after = (t: Partial<TrackInfo> | null) => {
    chooseSubtitle("a", t);
    return [readPlayerPrefs("a")?.subChoice, readPlayerPrefs("a")?.subLang];
  };
  expect(after({ lang: "eng" })).toEqual(["own", "eng"]);
  expect(after({})).toEqual(["own", "eng"]);
  expect(after({ lang: "ara" })).toEqual([undefined, "eng"]);
  expect(after(null)).toEqual(["off", "eng"]);
  expect(after({ title: "film.srt" })).toEqual([undefined, "eng"]);
  expect(after({ lang: "fre" })).toEqual(["own", "fre"]);
  expect(after({ lang: "ar", externalFilename: "/x/ai-subs/a.srt" })).toEqual([undefined, "fre"]);
});

it("starts with a suggestion only when it is Arabic, and with whatever was pressed", async () => {
  const { startChoice } = await open();
  const kept = (subtitlePreselect: PlayerSrc["subtitlePreselect"], auto = true) => startChoice({ subtitlePreselect } as PlayerSrc, auto) !== null;
  const [english, arabic] = [{ off: false, url: "u", lang: "English" }, { off: false, url: "u", lang: "Arabic" }];
  expect([kept(undefined), kept({ off: true }), kept(english), kept(arabic)]).toEqual([false, false, false, true]);
  expect([{ off: true }, english, arabic].map((c) => kept({ ...c, byHand: true }))).toEqual([true, true, true]);
  expect([{ off: true }, english, arabic].map((c) => kept(c, false))).toEqual([true, true, true]);
});
