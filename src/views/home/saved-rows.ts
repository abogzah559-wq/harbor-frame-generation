import { normalizeName } from "@/lib/addons";
import { loadDisabledAddons, loadInstalled } from "@/lib/addon-store";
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
    else if (lost(row) && !names.has(name(row))) {
      out.splice(next++, 0, row);
      if (opts.dedup) names.add(name(row));
    }
  }
  return out;
}

/** The address of the addon a row comes from. */
export const baseOf = (row: Pick<HomeRow, "metas">) => row.metas[0]?.addonOrigin?.base;

/** Rows of Harbor itself; the titles of the others name their addon. */
export const isOwnRow = (row: Pick<HomeRow, "metas">): boolean => !baseOf(row);

/** Whether the addon behind this row was turned off here. */
export const isOffRow = (row: HomeRow): boolean => loadDisabledAddons().has(`${baseOf(row)}/manifest.json`);

/** What was saved while no account was open, without the rows of addons that
 *  were deleted since: with no account, every addon there is is on this PC. */
export function withoutDeletedAddons<T extends { rows: HomeRow[] }>(saved: T | null): T | null {
  if (!saved) return null;
  const here = new Set(loadInstalled().map((a) => a.transportUrl.replace(/\/manifest\.json$/, "")));
  const rows = saved.rows.filter((row) => isOwnRow(row) || here.has(baseOf(row)!));
  return rows.length > 0 ? { ...saved, rows } : null;
}
