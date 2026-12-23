import { expect, it, vi } from "vitest";
import { noUsage } from "./gemini";
import { loadSaved, writeSaved } from "./store";

const files = vi.hoisted(() => new Map<string, string>());
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, { name, contents }: { name: string; contents: string }) => {
    if (cmd === "subtitle_cache_read") return files.get(name) ?? null;
    await new Promise((r) => setTimeout(r, contents.includes("first") ? 30 : 5));
    files.set(name, contents);
  },
}));

it("reads only once everything before is saved, and in order", async () => {
  const saved = (text: string) => ({ v: 1 as const, lines: { [text]: ["س", 2] as [string, 1 | 2] }, names: [], usage: noUsage });
  void writeSaved("a", saved("first"));
  void writeSaved("a", saved("second"));
  expect((await loadSaved("a"))?.lines).toEqual({ second: ["س", 2] });
});
