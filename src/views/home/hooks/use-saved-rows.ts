import { useEffect, useRef, useState } from "react";
import { readHomeCache, writeHomeCache } from "../home-rows";
import type { HomeRow } from "../home-types";

/**
 * A group of home rows: the ones saved last time at once, then the fresh ones.
 *
 * `scope` says whose rows these are (account, language, chosen lists…). Rows
 * saved for another scope are not shown. Null: the group is off.
 */
export function useSavedRows(name: string, scope: string | null, build: () => Promise<HomeRow[]>): HomeRow[] {
  const [state, setState] = useState<{ scope: string; rows: HomeRow[] } | null>(null);
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    if (scope == null) return;
    const key = `harbor.home.rows.v1:${name}`;
    const saved = readHomeCache(key, [], scope);
    if (saved) setState((prev) => (prev?.scope === scope && prev.rows.length > 0 ? prev : { scope, rows: saved.rows }));
    let cancelled = false;
    buildRef
      .current()
      .then((rows) => {
        // Services answer with nothing when they cannot be reached: the saved
        // rows are worth more than that.
        if (cancelled || (rows.length === 0 && saved)) return;
        setState({ scope, rows });
        writeHomeCache(key, rows, [], scope);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [name, scope]);

  return state && state.scope === scope ? state.rows : EMPTY;
}

const EMPTY: HomeRow[] = [];
