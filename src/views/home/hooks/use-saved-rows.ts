import { useCallback, useEffect, useRef, useState } from "react";
import { readHomeCache, writeHomeCache } from "../home-rows";
import type { HomeRow } from "../home-types";
import { withLostRows } from "../saved-rows";

/**
 * A group of home rows: the ones saved last time at once, then the fresh ones.
 *
 * `scope` says whose rows these are (account, language, chosen lists…). Rows
 * saved for another scope are not shown. Null: the group is off.
 *
 * `build` names the rows it could not get (`onLost`): they keep their saved copy.
 *
 * They are asked for again when `again` changes.
 *
 * The second value changes the rows on screen (further pages); that is not saved.
 */
export function useSavedRows(
  name: string,
  scope: string | null,
  build: (onLost: (key: string) => void) => Promise<HomeRow[]>,
  again = 0,
): [HomeRow[], (make: (rows: HomeRow[]) => HomeRow[]) => void] {
  const [state, setState] = useState<{ scope: string; rows: HomeRow[] } | null>(null);
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    if (scope == null) return;
    const key = `harbor.home.rows.v1:${name}`;
    const saved = readHomeCache(key, [], scope);
    if (saved) setState((prev) => (prev?.scope === scope && prev.rows.length > 0 ? prev : { scope, rows: saved.rows }));
    let cancelled = false;
    const lost = new Set<string>();
    buildRef
      .current((row) => lost.add(row))
      .then((fresh) => {
        if (cancelled) return;
        const rows = withLostRows(fresh, saved?.rows ?? [], (r) => lost.has(r.key));
        setState({ scope, rows });
        if (rows.length > 0) writeHomeCache(key, rows, [], scope);
        else if (saved) localStorage.removeItem(key);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [name, scope, again]);

  const change = useCallback((make: (rows: HomeRow[]) => HomeRow[]) => {
    setState((now) => {
      const rows = now && make(now.rows);
      return rows && rows !== now.rows ? { ...now, rows } : now;
    });
  }, []);
  return [state && state.scope === scope ? state.rows : EMPTY, change];
}

const EMPTY: HomeRow[] = [];
