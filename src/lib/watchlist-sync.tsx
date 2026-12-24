import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { isBookmarked, library } from "@/lib/stremio";
import { fetchWatchlist } from "@/lib/trakt/watchlist";
import { useTrakt } from "@/lib/trakt/provider";
import { fetchWatchlist as fetchSimklWatchlist } from "@/lib/simkl/watchlist";
import { useSimkl } from "@/lib/simkl/provider";
import { listedIds, setLinkedWatchlist } from "@/lib/watchlist";

export function WatchlistSync() {
  const { authKey } = useAuth();
  const { isConnected: traktConnected } = useTrakt();
  const { isConnected: simklConnected } = useSimkl();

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
    };
  }, [traktConnected]);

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
    };
  }, [simklConnected]);

  return null;
}
