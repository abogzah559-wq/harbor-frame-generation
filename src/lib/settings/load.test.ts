import { describe, expect, it, vi } from "vitest";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => data.get(k) ?? null });
const { storedSettings } = await import("./load");

describe("settings read outside React", () => {
  it("are parsed once per change, however often they are asked for", () => {
    const parse = vi.spyOn(JSON, "parse");
    data.set("harbor.settings", JSON.stringify({ translateTitles: false }));
    for (let i = 0; i < 300; i++) expect(storedSettings().translateTitles).toBe(false);
    expect(parse).toHaveBeenCalledTimes(1);
    data.set("harbor.settings", JSON.stringify({ translateTitles: true }));
    expect(storedSettings().translateTitles).toBe(true);
    data.delete("harbor.settings");
    expect(storedSettings()).toMatchObject({ streaming: expect.any(Object) });
  });
});
