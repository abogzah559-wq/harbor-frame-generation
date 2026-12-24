import { describe, expect, it, vi } from "vitest";
import { buildRail, type ResolvedAddon } from "./store";

vi.mock("@/lib/diag-log", () => ({ diag: () => {} }));

const addon = (id: string, installed = false) =>
  ({
    transportUrl: `https://${id}/manifest.json`,
    installed,
    manifest: { id, name: id, version: "1.0.0", description: "torrent streams", resources: ["stream"], types: ["movie"], catalogs: [] },
  }) as unknown as ResolvedAddon;

describe("a row of the Discover tab", () => {
  it("keeps every card in its place after one is installed", () => {
    const ids = Array.from({ length: 12 }, (_, i) => `addon-${i}`);
    const places = new Map<string, number>();
    const row = (installed?: string) =>
      buildRail(new Map(ids.map((id) => [id, addon(id, id === installed)])), "streams-free", places).map((r) => r.manifest!.id);
    const first = row();
    expect(first).toHaveLength(12);
    expect(row(first[5])).toEqual(first);
    expect(row()).toEqual(first);
  });
});
