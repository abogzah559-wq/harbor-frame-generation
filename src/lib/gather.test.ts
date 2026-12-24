import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gathered } from "./gather";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("questions that go out together", () => {
  it("are one question, and everybody gets their own answer", async () => {
    const ask = vi.fn(async (keys: number[]) => new Map(keys.filter((k) => k !== 3).map((k) => [k, `answer ${k}`])));
    const get = gathered(ask, 50);
    const all = Promise.all([1, 2, 2, 3].map(get));
    await vi.runAllTimersAsync();
    expect(await all).toEqual(["answer 1", "answer 2", "answer 2", undefined]);
    expect(ask.mock.calls).toEqual([[[1, 2, 3]]]);

    const later = get(1);
    await vi.runAllTimersAsync();
    expect(await later).toBe("answer 1");
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it("are never more than the service takes at once", async () => {
    const ask = vi.fn(async (keys: number[]) => new Map(keys.map((k) => [k, k])));
    const get = gathered(ask, 2);
    const all = Promise.all([1, 2, 3, 4, 5].map(get));
    await vi.runAllTimersAsync();
    expect(await all).toEqual([1, 2, 3, 4, 5]);
    expect(ask.mock.calls).toEqual([[[1, 2]], [[3, 4]], [[5]]]);
  });
  it("fail together, and the next one is asked again", async () => {
    const ask = vi.fn(async (keys: number[]) => new Map(keys.map((k) => [k, k])));
    ask.mockRejectedValueOnce(new Error("away"));
    const get = gathered(ask, 50);
    const first = expect(Promise.all([get(1), get(2)])).rejects.toThrow("away");
    await vi.runAllTimersAsync();
    await first;
    const again = get(1);
    await vi.runAllTimersAsync();
    expect(await again).toBe(1);
  });
});
