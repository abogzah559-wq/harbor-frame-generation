import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/theme-storage", () => ({ loadBgImage: async () => null, loadOwnBgImages: async () => ({}), saveBgImage: async () => true }));

describe("a backup file", () => {
  const SIGN_IN = { "harbor.letterboxd.session.v1": "token", "harbor.home.rows.v1:letterboxd": "number", "harbor.home.rows.v1:letterboxd-public": "rows" };

  function storage(entries: Record<string, string>): Map<string, string> {
    const map = new Map(Object.entries(entries));
    vi.stubGlobal("localStorage", {
      get length() {
        return map.size;
      },
      key: (i: number) => [...map.keys()][i] ?? null,
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    });
    return map;
  }

  it("neither carries nor brings back a Letterboxd sign-in", async () => {
    const { applyBackup, buildBackup, parseBackup } = await import("./backup");
    storage({ "harbor.settings": "{}", ...SIGN_IN });
    const made = await buildBackup();
    expect(made.data).toEqual({ "harbor.settings": "{}" });

    const old = { ...made, data: { ...made.data, ...SIGN_IN } };
    const read = parseBackup(JSON.stringify(old));
    expect(read.ok && read.backup.data).toEqual({ "harbor.settings": "{}" });
    const now = storage({});
    await applyBackup(old);
    expect([...now.keys()]).toEqual(["harbor.settings"]);
  });
});
