import { beforeEach, expect, it, vi } from "vitest";
import { renderHook } from "@/lib/testing/render-hook";

const sent: string[] = [];
let online = true;
const arabic: Record<string, string> = { Pilot: "الحلقة التجريبية", "A long night.": "ليلة طويلة.", "M*A*S*H": "M*A*S*H" };
vi.mock("@/lib/safe-fetch", () => ({
  safeFetch: async (url: string) => {
    const q = new URL(url).searchParams.get("q")!;
    sent.push(q);
    if (!online) throw new Error("offline");
    return { ok: true, json: async () => [[[q.split("\n").map((l) => arabic[l] ?? `عربي ${l.length}`).join("\n")]]] };
  },
}));
const disk = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) });
vi.stubGlobal("requestIdleCallback", (run: () => void) => run());
const quiet = (ms = 200) => new Promise((ok) => setTimeout(ok, ms));

beforeEach(() => {
  vi.resetModules();
  sent.length = 0;
  disk.clear();
  online = true;
});

it("an episode that is only counted has no name", async () => {
  const { realEpisodeName } = await import("./arabic-text");
  for (const n of ["Episode 4", "episode 12", "Ep. 3", "E5", "#7", "الحلقة 9", "حلقة 2", "", undefined]) expect(realEpisodeName(n)).toBe("");
  for (const n of ["Pilot", "Episode IV", "Episode 4: The Return", "24 Hours", "عودة"]) expect(realEpisodeName(n)).toBe(n);
});

it("names and stories of a season go out together, once, and stay known", async () => {
  const m = await import("./arabic-text");
  const episodes = [{ name: "Pilot", overview: "A long night." }, { name: "Episode 2", overview: "" }, { name: "M*A*S*H" }, { name: "عودة" }];
  const shown = [];
  for (const e of episodes) shown.push(await renderHook((p: { e: { name: string; overview?: string } }) => m.useArabicEpisode(p.e), { e }));
  expect(shown.map((h) => h.result.current.name)).toEqual(["Pilot", "", "M*A*S*H", "عودة"]);
  // Held back until they are Arabic.
  expect(shown.map((h) => !!h.result.current.waiting)).toEqual([true, false, true, false]);
  await quiet();
  expect(shown.map((h) => h.result.current)).toEqual([{ name: "الحلقة التجريبية", overview: "ليلة طويلة." }, { name: "", overview: "" }, { name: "M*A*S*H" }, { name: "عودة" }]);
  expect(sent).toEqual(["Pilot\nA long night.\nM*A*S*H"]);
  await renderHook(() => m.useArabicEpisode(episodes[0]), {});
  await quiet();
  expect(sent.length).toBe(1);
  expect(m.arabicEpisodeNow(episodes[0]).name).toBe("الحلقة التجريبية");
  await quiet(1500);
  expect(disk.get("harbor.ar-text.v1")).toContain("الحلقة التجريبية");
});

it("without the translation service the English stays, and it is asked for again", async () => {
  online = false;
  const m = await import("./arabic-text");
  const first = await renderHook(() => m.useArabicEpisode({ name: "Pilot" }), {});
  await quiet();
  expect(first.result.current).toEqual({ name: "Pilot" });
  online = true;
  const later = await renderHook(() => m.useArabicEpisode({ name: "Pilot" }), {});
  await quiet();
  expect(later.result.current.name).toBe("الحلقة التجريبية");
});

it("long stories are split over several requests", async () => {
  const m = await import("./arabic-text");
  for (let i = 0; i < 20; i++) await renderHook(() => m.useArabicEpisode({ overview: `${i} ${"word ".repeat(80)}` }), {});
  await quiet();
  expect(sent.length).toBe(2);
  // The address is what the service limits, and there a space takes three letters.
  expect(Math.max(...sent.map((q) => encodeURIComponent(q).length))).toBeLessThanOrEqual(7000);
});

it("the life of an actor is asked for paragraph by paragraph, and only when wanted", async () => {
  const m = await import("./arabic-text");
  const show = (text: string, wanted?: boolean) => renderHook((p: { text: string; wanted?: boolean }) => m.useArabicText(p.text, p.wanted), { text, wanted });
  const life = await show("Pilot\n\nA long night.");
  expect(life.result.current).toBe("Pilot\n\nA long night.");
  await show("Not yet", false);
  await quiet();
  expect(life.result.current).toBe("الحلقة التجريبية\nليلة طويلة.");
  expect(sent).toEqual(["Pilot\nA long night."]);
  expect((await show("نص عربي")).result.current).toBe("نص عربي");
});

it("nothing is lost of a paragraph longer than one request", async () => {
  const m = await import("./arabic-text");
  const long = Array.from({ length: 400 }, (_, i) => `Sentence number ${i} of a very long life.`).join(" ");
  await renderHook(() => m.useArabicText(long), {});
  await quiet();
  expect(sent.length).toBeGreaterThan(1);
  expect(sent.join(" ").replace(/\n/g, " ")).toBe(long);
});
