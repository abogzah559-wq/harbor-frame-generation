import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Account, DebridResult, DebridStore } from "./types";

const DAY = 86_400;
const now = Date.UTC(2026, 11, 23);
const sec = now / 1000;

const saved = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) });

const load = async () => {
  vi.resetModules();
  return import("./status");
};
const ok = (a: Partial<Account>): DebridResult<Account> => ({ ok: true, data: { slug: "rd", premium: false, ...a } });
const service = (answers: Array<DebridResult<Account>>) => {
  const account = vi.fn(async () => answers.shift() ?? ({ ok: false, code: "network", status: 0 } as const));
  return { client: { slug: "rd", name: "Real-Debrid", account } as unknown as DebridStore, account };
};
const stored = () => JSON.parse(saved.get("harbor.debrid.status.v1") ?? "{}").rd;

beforeEach(() => saved.clear());

describe("a subscription", () => {
  it("runs while the service says premium", async () => {
    const { judge } = await load();
    expect(judge(ok({ premium: true, premiumUntil: sec + DAY }), now).state).toBe("active");
    expect(judge(ok({ premium: true }), now).state).toBe("active");
  });
  it("has ended when the last paid day is behind", async () => {
    const { judge, plays } = await load();
    const s = judge(ok({ premiumUntil: sec - 3 * DAY }), now);
    expect(s).toEqual({ state: "expired", until: sec - 3 * DAY });
    expect(plays({ ...s, checkedAt: now, keyTag: "" })).toBe(false);
  });
  it("never existed on a free account, except TorBox's free plan which plays", async () => {
    const { judge } = await load();
    expect(judge(ok({}), now).state).toBe("none");
    expect(judge(ok({ slug: "tb" }), now).state).toBe("active");
    expect(judge(ok({ slug: "tb", premiumUntil: sec - DAY }), now).state).toBe("expired");
  });
  it("is not called over because the internet is down", async () => {
    const { judge, plays } = await load();
    const s = judge({ ok: false, code: "network", status: 0 }, now);
    expect(s.state).toBe("unknown");
    expect(plays({ ...s, checkedAt: now, keyTag: "" })).toBe(true);
    expect(plays(undefined)).toBe(true);
  });
});

describe("asking", () => {
  it("happens once for the same key and again for another", async () => {
    const { checkDebrid } = await load();
    const { client, account } = service([ok({ premium: true }), ok({ premium: true })]);
    await Promise.all([checkDebrid(client, "a"), checkDebrid(client, "a")]);
    await checkDebrid(client, "a");
    expect(account).toHaveBeenCalledTimes(1);
    await checkDebrid(client, "b");
    expect(account).toHaveBeenCalledTimes(2);
  });
  it("keeps what is known when there is no answer", async () => {
    const { checkDebrid } = await load();
    const { client } = service([ok({ premiumUntil: 1000 })]);
    await checkDebrid(client, "a");
    await checkDebrid(client, "a", true);
    expect(stored().state).toBe("expired");
  });
  it("does not store the key", async () => {
    const { checkDebrid } = await load();
    await checkDebrid(service([ok({ premium: true })]).client, "SECRETKEY123");
    expect([...saved.values()].join()).not.toContain("SECRETKEY123");
  });
  it("happens again right after the last paid day, and soon for an ended one", async () => {
    const { isFresh } = await load();
    const s = { keyTag: "k", checkedAt: now, state: "active" as const, until: sec + 60 };
    expect(isFresh(s, "k", now + 30_000)).toBe(true);
    expect(isFresh(s, "k", now + 61_000)).toBe(false);
    expect(isFresh({ ...s, state: "expired", until: undefined }, "k", now + 11 * 60_000)).toBe(false);
  });
});
