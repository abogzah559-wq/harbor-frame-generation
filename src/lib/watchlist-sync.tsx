import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { isBookmarked, library } from "@/lib/stremio";
import { fetchWatchlist } from "@/lib/trakt/watchlist";
import { useTrakt } from "@/lib/trakt/provider";
import { fetchWatchlist as fetchSimklWatchlist } from "@/lib/simkl/watchlist";
import { useSimkl } from "@/lib/simkl/provider";
import { emitListToast } from "@/components/lists/list-toast";
import { useT } from "@/lib/i18n";
import { listedIds, onUnsaveFailed, setLinkedWatchlist } from "@/lib/watchlist";

/** Keeps the marks in step with the accounts. Those of one account go with it: the
 *  next profile has a list of its own. */
export function WatchlistSync() {
  const { authKey } = useAuth();
  const { isConnected: traktConnected, username: traktUser } = useTrakt();
  const { isConnected: simklConnected, username: simklUser } = useSimkl();
  const t = useT();

  useEffect(
    () => onUnsaveFailed(() => emitListToast(t("Couldn't take it off the watchlist. Check your connection and try again."), true)),
    [t],
  );

  useEffect(() => {
    if (!authKey) {
      setLinkedWatchlist("stremio", []);
      return;
    }
    let cancelled = false;
    const asked = Date.now();
    library(authKey)
      .then((items) => {
        if (!cancelled) setLinkedWatchlist("stremio", items.filter(isBookmarked).map((it) => [it._id]), asked);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      setLinkedWatchlist("stremio", []);
    };
  }, [authKey]);

  useEffect(() => {
    if (!traktConnected) {
      setLinkedWatchlist("trakt", []);
      return;
    }
    let cancelled = false;
    const asked = Date.now();
    let failed = false;
    fetchWatchlist(() => (failed = true))
      .then((items) => {
        if (!cancelled && !failed) setLinkedWatchlist("trakt", items.map(listedIds), asked);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      setLinkedWatchlist("trakt", []);
    };
  }, [traktConnected, traktUser]);

  useEffect(() => {
    if (!simklConnected) {
      setLinkedWatchlist("simkl", []);
      return;
    }
    let cancelled = false;
    const asked = Date.now();
    let failed = false;
    fetchSimklWatchlist(() => (failed = true))
      .then((items) => {
        if (!cancelled && !failed) setLinkedWatchlist("simkl", items.map(listedIds), asked);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      setLinkedWatchlist("simkl", []);
    };
  }, [simklConnected, simklUser]);

  return null;
}
