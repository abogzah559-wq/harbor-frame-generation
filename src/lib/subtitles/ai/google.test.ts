import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGoogle, parseGoogle } from "./google";

const answer = (form: string) => {
  const q = new URLSearchParams(form).getAll("q");
  return { status: 200, body: JSON.stringify(q.map((t) => [`ع:${t}`, "en"])) };
};

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("google", () => {
  it("reads the answer line by line", () => {
    expect(parseGoogle('[["أ","en"],["ب","en"]]', 2)).toEqual(["أ", "ب"]);
    expect(parseGoogle('["أ","ب"]', 2)).toEqual(["أ", "ب"]);
    expect(parseGoogle('["أ","en"]', 1)).toEqual(["أ"]);
    expect(parseGoogle('[["أ","en"]]', 2)).toBeNull();
    expect(parseGoogle("<html>sorry</html>", 1)).toBeNull();
  });

  it("splits long lists, two requests at a time, and keeps the order", async () => {
    let open = 0;
    let most = 0;
    const g = createGoogle(async (_url, form) => {
      most = Math.max(most, ++open);
      await new Promise((r) => setTimeout(r, 1));
      open--;
      return answer(form);
    });
    const lines = Array.from({ length: 250 }, (_, i) => `line ${i} & more`);
    expect(await g.translate(lines)).toEqual(lines.map((l) => `ع:${l}`));
    expect(most).toBe(2);
  });

  it("uses the second address after a refusal, rests, then comes back", async () => {
    let now = 0;
    let refuse = 1;
    const urls: string[] = [];
    const g = createGoogle(async (url, form) => {
      urls.push(url.includes("googleapis") ? "A" : "B");
      return urls.at(-1) === "A" ? { status: 429, body: "" } : refuse-- > 0 ? answer(form) : { status: 429, body: "" };
    }, () => now);
    expect(await g.translate(["x"])).toEqual(["ع:x"]);
    expect(g.restingMs()).toBe(0);
    expect(await g.translate(["x"])).toBeNull();
    expect(g.restingMs()).toBe(15_000);
    await g.translate(["x"]);
    expect(urls.join("")).toBe("ABB");
    now = 15_000;
    await g.translate(["x"]);
    expect(urls.join("")).toBe("ABBAB");
    expect(g.restingMs()).toBe(30_000);
  });
});
