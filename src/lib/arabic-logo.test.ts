import { expect, it, vi } from "vitest";

vi.mock("@/lib/settings", () => ({ useSettings: () => ({ settings: { tmdbKey: "" } }) }));
const { pickArabicLogo } = await import("./arabic-logo");

const logo = (file_path: string, iso_639_1: string | null, vote_average = 0) => ({ file_path, iso_639_1, vote_average });

it("takes an Arabic logo only", () => {
  expect(pickArabicLogo([logo("/en.png", "en", 9), logo("/ja.png", "ja", 9), logo("/none.png", null, 9)])).toBe("");
  expect(pickArabicLogo(undefined)).toBe("");
  expect(pickArabicLogo([logo("/en.png", "en", 9), logo("/ar.png", "ar")])).toBe("/ar.png");
});

it("prefers the best liked one with a clear ground, and asks for drawings as pictures", () => {
  expect(pickArabicLogo([logo("/photo.jpg", "ar", 9), logo("/a.png", "ar", 1), logo("/b.svg", "ar", 5)])).toBe("/b.png");
});
