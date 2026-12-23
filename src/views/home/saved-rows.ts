import type { HomeRow } from "./home-types";

/** The fresh rows, and in its old place the saved copy of every row that could
 *  not be had this time. What is only missing because it is empty now is gone. */
export function withLostRows(fresh: HomeRow[], saved: HomeRow[], lost: ReadonlySet<string>): HomeRow[] {
  const out = [...fresh];
  const at = (key: string) => out.findIndex((r) => r.key === key);
  let next = 0;
  for (const row of saved) {
    const there = at(row.key);
    if (there >= 0) next = there + 1;
    else if (lost.has(row.key)) out.splice(next++, 0, row);
  }
  return out;
}
