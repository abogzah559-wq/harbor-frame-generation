import { useCallback } from "react";
import { emitListToast } from "@/components/lists/list-toast";
import { useT } from "@/lib/i18n";
import { removeFromWatchlist, type WatchlistInput } from "@/lib/watchlist";

/** Takes a title off the watchlist, and says so when a service did not go along:
 *  its mark is back then. */
export function useUnsave(): (title: WatchlistInput) => void {
  const t = useT();
  return useCallback(
    (title) => {
      void removeFromWatchlist(title).then((done) => {
        if (!done) emitListToast(t("Couldn't take it off the watchlist. Check your connection and try again."), true);
      });
    },
    [t],
  );
}
