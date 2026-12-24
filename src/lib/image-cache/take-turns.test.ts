import { expect, it } from "vitest";
import { takeTurns } from "./take-turns";

it("runs a few at a time, the urgent ones first, and goes on after a failure", async () => {
  const turn = takeTurns(2);
  const started: string[] = [];
  const end = new Map<string, (ok: boolean) => void>();
  const job = (name: string) => () =>
    new Promise<string>((yes, no) => {
      started.push(name);
      end.set(name, (ok) => (ok ? yes(name) : no(new Error(name))));
    });
  const settle = () => new Promise((r) => setTimeout(r));
  const all = Promise.allSettled([turn(job("a"), false), turn(job("b"), false), turn(job("c"), false), turn(job("d"), true)]);
  await settle();
  expect(started).toEqual(["a", "b"]);
  end.get("a")!(false);
  await settle();
  expect(started).toEqual(["a", "b", "d"]);
  end.get("b")!(true);
  await settle();
  expect(started).toEqual(["a", "b", "d", "c"]);
  end.get("c")!(true);
  end.get("d")!(true);
  expect((await all).map((r) => r.status)).toEqual(["rejected", "fulfilled", "fulfilled", "fulfilled"]);
});
