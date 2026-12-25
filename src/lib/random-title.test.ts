import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Meta } from "@/lib/cinemeta";

const watched = new Set<string>();
vi.mock("@/lib/watched-flag", () => ({ isMetaWatched: (id: string) => watched.has(id) }));
const lately = new Set<string>();
vi.mock("@/lib/surprise-me", () => ({ recentPicks: () => new Set(lately), rememberPick: (id: string) => lately.add(id) }));
const { randomTitle } = await import("./random-title");

const film = (id: string) => ({ id, type: "movie", name: id }) as Meta;

describe("randomTitle", () => {
  beforeEach(() => {
    watched.clear();
    lately.clear();
  });
  it("gives what was neither watched nor picked lately", async () => {
    watched.add("a");
    lately.add("b");
    for (let i = 0; i < 20; i++) {
      lately.delete("c");
      expect((await randomTitle([async () => ["a", "b", "c"].map(film)]))?.id).toBe("c");
    }
  });
  it("gives one that was seen when there is no other", async () => {
    watched.add("a");
    expect((await randomTitle([async () => [film("a")]]))?.id).toBe("a");
  });
  it("goes on to another list when one has nothing or fails", async () => {
    const lists = [async () => [], async () => Promise.reject(new Error("off")), async (page: number) => (page === 1 ? [film("z")] : [])];
    expect((await randomTitle(lists))?.id).toBe("z");
    expect(await randomTitle([async () => []])).toBeNull();
  });
});
