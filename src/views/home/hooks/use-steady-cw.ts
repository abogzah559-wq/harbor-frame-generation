import { useEffect, useMemo, useState } from "react";
import { isCwDismissed } from "@/lib/cw-dismiss";
import { readCw, withNewer, writeCw } from "@/lib/cw-saved";
import { listLocalCw } from "@/lib/local-cw";
import { manualWatchedLibraryItems } from "@/lib/manual-watched";
import type { LibraryItem } from "@/lib/stremio";

/** The library has answered: the other services get this much longer. */
const OTHERS_MS = 5000;
/** Nothing saved and no answer: show what this machine knows after this long. */
const FIRST_MS = 5000;

type Input = {
  /** profile and account the list belongs to */
  scope: string;
  /** the list as it is being put together */
  live: LibraryItem[];
  /** what was watched on this machine */
  local: LibraryItem[];
  /** the library has answered (or there is none) */
  library: boolean;
  /** the library could not be reached */
  failed: boolean;
  /** every other service that shapes the list has answered as well */
  complete: boolean;
  /** changes whenever a title is removed from the list */
  version: string;
};

/**
 * Continue Watching without its construction showing: the list saved last time
 * until the live one is complete, then the live one, which is saved in turn.
 */
export function useSteadyCw({ scope, live, local, library, failed, complete, version }: Input): {
  items: LibraryItem[];
  /** nothing to show yet, but there may be */
  loading: boolean;
  /** nothing to show because the library could not be reached */
  lost: boolean;
} {
  const saved = useMemo(() => readCw(scope), [scope]);
  const [liveScope, setLiveScope] = useState<string | null>(null);
  const isLive = liveScope === scope;
  const hasSaved = !!saved?.items.length;

  useEffect(() => {
    if (isLive) return;
    if ((library && complete) || (failed && !hasSaved)) return setLiveScope(scope);
    if (!library && hasSaved) return;
    const timer = window.setTimeout(() => setLiveScope(scope), library ? OTHERS_MS : FIRST_MS);
    return () => window.clearTimeout(timer);
  }, [isLive, library, failed, complete, hasSaved, scope]);

  useEffect(() => {
    if (!isLive || !library) return;
    const timer = window.setTimeout(() => writeCw(scope, live), 800);
    return () => window.clearTimeout(timer);
  }, [isLive, library, live, scope]);

  const savedItems = useMemo(() => {
    if (!saved) return [];
    const localIds = new Set(listLocalCw().map((e) => e.id));
    const manualIds = new Set(manualWatchedLibraryItems().map((i) => i._id));
    return withNewer(saved, local).filter(
      (i) => {
        const id = (i.follows ?? i)._id;
        return !isCwDismissed(i) && (!i.local || localIds.has(id)) && (!i.manualWatched || manualIds.has(id));
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved, local, version]);

  if (isLive) {
    const unknown = live.length === 0 && !library;
    return { items: live, loading: unknown && !failed, lost: unknown && failed };
  }
  return { items: savedItems, loading: savedItems.length === 0 && !hasSaved, lost: false };
}
