import { expect, it } from "vitest";
import type { Meta } from "@/lib/cinemeta";
import { withPage } from "./pages";

const titles = (...ids: string[]) => ids.map((id) => ({ id, type: "movie", name: id }) as Meta);
const ids = (p: { metas: Meta[] | null }) => p.metas?.map((m) => m.id).join("");
const none = { metas: null, page: 0, more: true, error: null, failures: 0 };

it("the first page takes the place of what was kept, the others are added", () => {
  const kept = { ...none, metas: titles("a", "b") };
  const one = withPage(kept, titles("b", "c", "c"), 1);
  expect(ids(one)).toBe("bc");
  expect(ids(withPage(one, titles("c", "d"), 2))).toBe("bcd");
});

it("a list that does not answer keeps what it had", () => {
  expect(withPage({ ...none, metas: titles("a") }, [], 1)).toMatchObject({ metas: titles("a"), more: false });
  expect(withPage(none, [], 1)).toMatchObject({ metas: [], more: false });
  expect(withPage(withPage(none, titles("a"), 1), [], 2)).toMatchObject({ metas: titles("a"), more: false });
});
