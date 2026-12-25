import { afterEach, beforeEach, expect, it, vi } from "vitest";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
let answers: typeof import("./kept-answers");

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  answers = await import("./kept-answers");
});
afterEach(() => void vi.useRealTimers());

it("asks once for all who want to know at the same time, and not again while it is new", async () => {
  const ask = vi.fn(async () => "a");
  expect(await Promise.all([answers.kept("k", ask), answers.kept("k", ask)])).toEqual(["a", "a"]);
  await vi.advanceTimersByTimeAsync(HOUR);
  expect(await answers.kept("k", ask)).toBe("a");
  expect(ask).toHaveBeenCalledTimes(1);
});

it("gives an older answer at once, and says when the new one is another", async () => {
  const heard = vi.fn();
  answers.onNewAnswer(heard);
  await answers.kept("k", async () => "a");
  await vi.advanceTimersByTimeAsync(DAY);
  expect(await answers.kept("k", async () => "a")).toBe("a");
  await vi.advanceTimersByTimeAsync(1000);
  expect(heard).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(DAY);
  expect(await answers.kept("k", async () => "b")).toBe("a");
  await vi.advanceTimersByTimeAsync(1000);
  expect(heard).toHaveBeenCalledTimes(1);
  expect(await answers.kept("k", async () => "c")).toBe("b");
});

it("keeps what it has when the service is away, however old it is", async () => {
  await answers.kept("k", async () => "a");
  await vi.advanceTimersByTimeAsync(90 * DAY);
  expect(await answers.kept("k", () => Promise.reject(new Error("offline")))).toBe("a");
  expect(await answers.kept("k", async () => null)).toBe("a");
  expect(await answers.kept("k", async () => "b")).toBe("b");
});

it("does not keep a failure or an empty answer", async () => {
  await expect(answers.kept("k", () => Promise.reject(new Error("offline")))).rejects.toThrow("offline");
  expect(await answers.kept("k", async () => null)).toBeNull();
  expect(await answers.kept("k", async () => "a")).toBe("a");
});

it("asks first for what is reckoned from the latest answer, and has the old one when the service is away", async () => {
  await answers.kept("k", async () => "a");
  await vi.advanceTimersByTimeAsync(DAY);
  expect(await answers.kept("k", () => Promise.reject(new Error("offline")), true)).toBe("a");
  expect(await answers.kept("k", async () => "b", true)).toBe("b");
});
