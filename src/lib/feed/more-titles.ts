import { useCallback, useRef } from "react";
import type { Meta } from "@/lib/cinemeta";

type PagedRow = {
  key: string;
  metas: Meta[];
  page: number;
  hasMore: boolean;
  fetcher?: (page: number) => Promise<Meta[]>;
};

/** The row with the titles of its next page, `most` at the most. */
export function growRow<R extends PagedRow>(row: R, more: Meta[], page: number, most: number): R {
  const here = new Set(row.metas.map((m) => m.id));
  const fresh = more.filter((m) => !here.has(m.id));
  const metas = [...row.metas, ...fresh].slice(0, most);
  return { ...row, metas, page, hasMore: fresh.length > 0 && metas.length < most };
}

/** Asks for the next page of a row, once at a time. `change` puts the row the
 *  function makes in the place of the one with that key. */
export function useMoreTitles<R extends PagedRow>(rows: R[], change: (key: string, make: (row: R) => R) => void, most: number) {
  const latest = useRef({ rows, change });
  latest.current = { rows, change };
  const busy = useRef(new Set<string>());
  return useCallback(
    (key: string) => {
      const row = latest.current.rows.find((r) => r.key === key);
      if (!row?.fetcher || !row.hasMore || row.metas.length === 0 || row.metas.length >= most || busy.current.has(key)) return;
      busy.current.add(key);
      const page = row.page + 1;
      row
        .fetcher(page)
        .then((more) => latest.current.change(key, (r) => growRow(r, more, page, most)))
        .catch(() => {}) // asked again the next time the end is reached
        .finally(() => busy.current.delete(key));
    },
    [most],
  );
}

/** `rows` with the one of that key made anew; the same array when it is not among them. */
export function withRow<R extends { key: string }>(rows: R[], key: string, make: (row: R) => R): R[] {
  return rows.some((r) => r.key === key) ? rows.map((r) => (r.key === key ? make(r) : r)) : rows;
}
