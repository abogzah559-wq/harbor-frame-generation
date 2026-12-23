import { normalizeName } from "@/lib/addons";
import type { HomeRow } from "./home-types";

/** The fresh rows, and in its old place the saved copy of every row that could
 *  not be had this time. What is only missing because it is empty now is gone. */
export function withLostRows(
  fresh: HomeRow[],
  saved: HomeRow[],
  lost: (row: HomeRow) => boolean,
  opts: { dedup?: boolean } = {},
): HomeRow[] {
  const out = [...fresh];
  const name = (r: HomeRow) => normalizeName(r.name, r.type);
  const names = new Set(opts.dedup ? fresh.map(name) : []);
  let next = 0;
  for (const row of saved) {
    const there = out.findIndex((r) => r.key === row.key);
    if (there >= 0) next = there + 1;
    else if (lost(row) && !names.has(name(row))) out.splice(next++, 0, row);
  }
  return out;
}

/** Rows of Harbor itself; the others belong to addons. */
export const isOwnRow = (row: HomeRow): boolean => /^(tmdb|cm)-/.test(row.key);
