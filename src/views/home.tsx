import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BackToTop } from "@/components/back-to-top";
import { HeroCarousel } from "@/components/hero-carousel";
import { ThmanyahNudge, TmdbNudge } from "@/components/nudge";
import { Row, ScrollRootContext } from "@/components/row";
import {
  applyHomeRowCustomization,
  effectiveOrder,
  moveRow,
  renameRow,
  resetHomeRows,
  toggleHeroSource,
  toggleRowHidden,
  toggleRowNumerals,
  type HomeRowCustomization,
} from "@/lib/home-customization";
import { TopRankCard } from "@/components/top-rank-card";
import { hasTmdbProviderAddon, loadAddonRows, userAddons, type AddonRow } from "@/lib/addons";
import { isAnimeRow } from "@/views/anime";
import { buildArabicHomeRows } from "@/lib/arabic/home-rows";
import { useAuth } from "@/lib/auth";
import { type Meta } from "@/lib/cinemeta";
import { t, useT, useUiLanguage } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { trackEvent } from "@/lib/discover";
import { publishResumeStates } from "@/lib/hover-preview/store";
import { readResumeEntry, saveResumeBatch } from "@/lib/resume";
import { dismissCw, useCwDismissVersion } from "@/lib/cw-dismiss";
import { belongsInCw, cwNameKey } from "@/lib/cw-eligible";
import { clearLocalCw, listLocalCw, localCwVersion, subscribeLocalCw } from "@/lib/local-cw";
import { dismissManualWatched, manualWatchedLibraryItems, manualWatchedVersion, subscribeManualWatched } from "@/lib/manual-watched";
import { repairLibraryNames } from "@/lib/stremio-repair";
import {
  cwSortKey,
  episodeFromVideoId,
  isCwMember,
  library,
  type LibraryItem,
} from "@/lib/stremio";
import { useTrakt } from "@/lib/trakt/provider";
import { buildTraktHomeRows } from "@/lib/trakt/home-rails";
import { fetchWatchedKeySet } from "@/lib/trakt/history";
import { recentlyPlayed, subscribePlayback, type WatchedSet } from "@/lib/playback-history";
import { detectAnimeForCw, useDetectedAnimeVersion } from "@/lib/anime-detect";
import { buildSimklHomeRows } from "@/lib/simkl/home-rails";
import { loadSimklWatchedMap, loadSimklStatusMap, type WatchlistStatus } from "@/lib/simkl/list-status";
import { fetchSimklPlaybackItems } from "@/lib/simkl/playback";
import { useSimkl } from "@/lib/simkl/provider";
import { useAnilist } from "@/lib/anilist/provider";
import { loadAnilistWatchedMap } from "@/lib/anilist/watched-map";
import { useLetterboxd } from "@/lib/stremboxd/provider";
import { buildLetterboxdHomeRows } from "@/lib/stremboxd/home-rails";
import { useProfiles } from "@/lib/profiles";
import { useMediaFavorites, type MediaEntry } from "@/lib/media-favorites";
import { useLocalWatchlist } from "@/lib/local-watchlist";
import { useScrollMemory, useView } from "@/lib/view";
import { CustomizableRows } from "./home/customizable-rows";
import { CustomizeBar } from "./home/customize-bar";
import { CWSection } from "./home/cw-section";
import { useCwAdvanceState } from "./home/hooks/use-cw-advance";
import { useHomeHero } from "./home/hooks/use-home-hero";
import { useSavedRows } from "./home/hooks/use-saved-rows";
import { isOffRow, isOwnRow, withLostRows } from "./home/saved-rows";
import { useSteadyCw } from "./home/hooks/use-steady-cw";
import { useOwned } from "./home/hooks/use-owned";
import { usePinnedRows } from "./home/hooks/use-pinned-rows";
import {
  buildAnimeHomeRows,
  buildCinemetaRows,
  buildTmdbRows,
  buildTmdbSpecs,
  homeCacheKey,
  isStreamingServiceRow,
  MAX_PER_ROW,
  mergeRows,
  readHomeCache,
  writeHomeCache,
} from "./home/home-rows";
import type { HomeRow } from "./home/home-types";
import { loadNuvioPresets } from "@/lib/nuvio/presets";
import { RowSkeleton } from "./home/row-skeleton";
import { AddSourceModal } from "@/components/add-source-modal";
import type { SourceRow } from "@/lib/custom-sources";

const NO_ITEMS: LibraryItem[] = [];
const NO_KEYS = new Set<string>();
const NO_EPISODES = new Map<string, Set<string>>();
const NO_STATUSES = new Map<string, WatchlistStatus>();

export function Home({ active = true }: { active?: boolean }) {
  const { authKey, user } = useAuth();
  const { settings, update } = useSettings();
  const t = useT();
  const uiLang = useUiLanguage();
  const [editMode, setEditMode] = useState(false);
  const [isAddSourceModalOpen, setAddSourceModalOpen] = useState(false);
  const [rows, setRows] = useState<HomeRow[]>([]);
  const [animeRows, setAnimeRows] = useState<HomeRow[]>([]);
  const [localWatched, setLocalWatched] = useState<WatchedSet>(() => recentlyPlayed());
  useEffect(() => subscribePlayback(() => setLocalWatched(recentlyPlayed())), []);
  const [heroPool, setHeroPool] = useState<Meta[]>([]);
  const cwVersion = useCwDismissVersion();
  const [, setTmdbProvidedByAddon] = useState(false);
  const [addonsTick, setAddonsTick] = useState(0);
  const { isConnected: traktConnected, username: traktName } = useTrakt();
  const { isConnected: simklConnected, username: simklName } = useSimkl();
  const { isConnected: anilistConnected, userName: anilistName } = useAnilist();
  const letterboxd = useLetterboxd();
  const profileId = useProfiles().activeId ?? "";
  // Every profile has its own accounts: what one of them answered is kept with
  // the account it is about.
  const { value: items, known: libraryKnown, set: setItems } = useOwned(authKey, NO_ITEMS);
  const traktOwner = traktConnected ? `${profileId}|${traktName ?? ""}` : null;
  const { value: traktWatched, set: setTraktWatched } = useOwned(traktOwner, NO_KEYS);
  const simklOwner = simklConnected ? `${profileId}|${simklName ?? ""}` : null;
  const { value: simklCw, set: setSimklCw } = useOwned(simklOwner, NO_ITEMS);
  const { value: simklWatchedMap, set: setSimklWatchedMap } = useOwned(simklOwner, NO_EPISODES);
  const { value: simklStatusMap, set: setSimklStatusMap } = useOwned(simklOwner, NO_STATUSES);
  const anilistOwner = anilistConnected ? `${profileId}|${anilistName ?? ""}` : null;
  const { value: anilistWatchedMap, set: setAnilistWatchedMap } = useOwned(anilistOwner, NO_EPISODES);
  // The services that have answered since the start (or failed to).
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set());
  const markAnswered = useCallback(
    (name: string) => setAnswered((prev) => (prev.has(name) ? prev : new Set(prev).add(name))),
    [],
  );
  const rowsRef = useRef<HomeRow[]>([]);
  const loadingRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const loadMore = useCallback((rowKey: string) => {
    if (loadingRef.current.has(rowKey)) return;
    const row = rowsRef.current.find((r) => r.key === rowKey);
    if (!row || !row.fetcher || !row.hasMore || row.metas.length === 0) return;
    if (row.metas.length >= MAX_PER_ROW) return;
    loadingRef.current.add(rowKey);
    const next = row.page + 1;
    row
      .fetcher(next)
      .then((more) => {
        setRows((rs) =>
          rs.map((r) => {
            if (r.key !== rowKey) return r;
            const ids = new Set(r.metas.map((m) => m.id));
            const fresh = more.filter((m) => !ids.has(m.id));
            const combined = [...r.metas, ...fresh];
            const reachedCap = combined.length >= MAX_PER_ROW;
            return {
              ...r,
              metas: reachedCap ? combined.slice(0, MAX_PER_ROW) : combined,
              page: next,
              hasMore: !reachedCap && fresh.length > 0,
            };
          }),
        );
      })
      .catch(() => {})
      .finally(() => {
        loadingRef.current.delete(rowKey);
      });
  }, []);

  useEffect(() => {
    const onAddonsChanged = () => setAddonsTick((t) => t + 1);
    window.addEventListener("harbor:addons-changed", onAddonsChanged);
    return () => window.removeEventListener("harbor:addons-changed", onAddonsChanged);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = homeCacheKey(settings, authKey);
    const cached = readHomeCache(cacheKey, settings.tmdbKey ? buildTmdbSpecs(settings) : []);
    if (cached) {
      setRows((prev) => (prev.length > 0 ? prev : cached.rows));
      setHeroPool((prev) => (prev.length > 0 ? prev : cached.hero));
    }
    (async () => {
      const isClassic = settings.homeMode === "classic";
      const dedupRows = isClassic ? false : !settings.homeShowAllAddonRows;
      const wanted = (rows: AddonRow[]) => (isClassic ? rows : rows.filter((a) => !isAnimeRow(a) && !isStreamingServiceRow(a.name)));

      let built: { rows: HomeRow[]; hero: Meta[] } = { rows: [], hero: [] };
      let fromAddons: AddonRow[] = [];
      // First start: show what we have now. With a cache on screen, wait for
      // the full set below so rows do not disappear and pop back in.
      // Harbor's own rows go first: an addon that answers before them waits.
      let own = isClassic;
      const showSoFar = () => {
        if (own && !cancelled && !cached) setRows(mergeRows(built.rows, fromAddons, { dedup: dedupRows }));
      };
      // Asked at the same time as the rows below, not after them.
      const lost = new Set<string>();
      const addonRows = loadAddonRows(authKey, {
        dedup: dedupRows,
        onPartial: (rows) => ((fromAddons = wanted(rows)), showSoFar()),
        onLost: (key) => lost.add(key),
      }).catch(() => [] as AddonRow[]);

      if (!isClassic) {
        built = settings.tmdbKey
          ? await buildTmdbRows(settings, (partial) => {
              if (cancelled || cached) return;
              built = partial;
              own = true;
              showSoFar();
              setHeroPool(partial.hero);
            }).catch(() => ({ rows: [] as HomeRow[], hero: [] as Meta[] }))
          : await buildCinemetaRows().catch(() => ({ rows: [] as HomeRow[], hero: [] as Meta[] }));
        if (built.rows.length === 0) {
          built = await buildCinemetaRows().catch(() => ({ rows: [] as HomeRow[], hero: [] as Meta[] }));
        }
      }
      if (cancelled) return;
      own = true;
      showSoFar();
      if (built.hero.length > 0 || !cached) setHeroPool(built.hero);

      const addons = wanted(await addonRows);
      if (cancelled) return;
      const noOwn = !isClassic && built.rows.length === 0;
      const finalRows = withLostRows(
        mergeRows(built.rows, addons, { dedup: dedupRows }),
        cached?.rows ?? [],
        (row) => lost.has(row.key) || (isOwnRow(row) ? noOwn : lost.has("*") && !isOffRow(row)),
        { dedup: dedupRows },
      );
      if (finalRows.length > 0 || !cached) {
        setRows(finalRows);
        writeHomeCache(cacheKey, finalRows, built.hero.length > 0 ? built.hero : (cached?.hero ?? []));
      }

      if (authKey) {
        const installed = await userAddons(authKey).catch(() => []);
        if (cancelled) return;
        setTmdbProvidedByAddon(hasTmdbProviderAddon(installed));
      }
    })().catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [authKey, settings.tmdbKey, settings.tmdbLanguage, settings.region, settings.homeMode, settings.homeShowAllAddonRows, addonsTick]);

  useEffect(() => {
    if (settings.hideContent.anime || settings.homeMode === "classic") {
      setAnimeRows([]);
      return;
    }
    let cancelled = false;
    const animeCacheKey = "harbor.home.rows.v1:anime";
    const cachedAnime = readHomeCache(animeCacheKey, []);
    if (cachedAnime) setAnimeRows((prev) => (prev.length > 0 ? prev : cachedAnime.rows));
    (async () => {
      const built = await buildAnimeHomeRows();
      if (cancelled) return;
      if (built.length > 0 || !cachedAnime) setAnimeRows(built);
      if (built.length > 0) writeHomeCache(animeCacheKey, built, []);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [settings.hideContent.anime, settings.homeMode]);

  const lang = settings.tmdbLanguage || "ar";
  const arabicRows = useSavedRows(
    "arabic",
    uiLang !== "ar" || settings.homeMode === "classic" || !settings.tmdbKey ? null : lang,
    (onLost) => buildArabicHomeRows(settings.tmdbKey, onLost),
  );
  const traktRows = useSavedRows(
    "trakt",
    traktConnected ? `${profileId}|${traktName ?? ""}|${lang}|${settings.tmdbKey ? "t" : "-"}` : null,
    (onLost) => buildTraktHomeRows(settings.tmdbKey, onLost),
  );
  const simklRows = useSavedRows(
    "simkl",
    simklConnected
      ? [
          profileId,
          simklName ?? "",
          lang,
          settings.tmdbKey ? "t" : "-",
          settings.simklHomeRailsEnabled,
          settings.simklUpNextRailEnabled,
          settings.simklTrendingRailEnabled,
          JSON.stringify(settings.simklGranularFilters),
        ].join("|")
      : null,
    (onLost) => buildSimklHomeRows(settings, onLost),
  );

  useEffect(() => {
    if (!traktOwner) return;
    let cancelled = false;
    fetchWatchedKeySet()
      .then((set) => {
        if (!cancelled) setTraktWatched(set);
      })
      .catch(() => {})
      .finally(() => !cancelled && markAnswered(`trakt:${traktOwner}`));
    return () => {
      cancelled = true;
    };
  }, [traktOwner, settings.tmdbKey, setTraktWatched, markAnswered]);

  useEffect(() => {
    if (!simklOwner) return;
    let cancelled = false;
    const watched = loadSimklWatchedMap()
      .then((map) => {
        if (!cancelled) setSimklWatchedMap(map);
      })
      .catch(() => {});
    const status = loadSimklStatusMap()
      .then((map) => {
        if (!cancelled) setSimklStatusMap(map);
      })
      .catch(() => {});
    void Promise.all([watched, status]).then(() => !cancelled && markAnswered(`simkl-lists:${simklOwner}`));
    return () => {
      cancelled = true;
    };
  }, [simklOwner, setSimklWatchedMap, setSimklStatusMap, markAnswered]);

  useEffect(() => {
    if (!simklOwner) return;
    let cancelled = false;
    fetchSimklPlaybackItems()
      .then((cw) => {
        if (!cancelled) setSimklCw(cw);
      })
      .catch(() => {})
      .finally(() => !cancelled && markAnswered(`simkl:${simklOwner}`));
    return () => {
      cancelled = true;
    };
  }, [simklOwner, setSimklCw, markAnswered]);

  // Full mode needs a session; public mode needs a configSegment.
  const letterboxdReady =
    letterboxd.isActive && (letterboxd.mode === "full" ? !!letterboxd.session : !!letterboxd.configSegment);
  const letterboxdRows = useSavedRows(
    "letterboxd",
    letterboxdReady
      ? JSON.stringify([
          profileId,
          letterboxd.mode,
          letterboxd.username,
          letterboxd.session?.userId ?? "",
          letterboxd.configSegment,
          letterboxd.selectedCatalogs,
          letterboxd.hiddenCatalogs,
          letterboxd.catalogOrder,
          letterboxd.listRefs?.map((l) => [l.id, l.name]),
        ])
      : null,
    (onLost) =>
      buildLetterboxdHomeRows(
        {
          configSegment: letterboxd.configSegment,
          selectedCatalogs: letterboxd.selectedCatalogs,
          hiddenCatalogs: letterboxd.hiddenCatalogs,
          catalogOrder: letterboxd.catalogOrder,
          session: letterboxd.session,
          listRefs: letterboxd.listRefs,
        },
        onLost,
      ),
  );

  const trackedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authKey) return;
    let cancelled = false;
    const load = () => {
      library(authKey)
        .then((libItems) => {
          if (cancelled) return;
          setItems(libItems);
          const importKey = `harbor.discover.libImported.${user?._id ?? "anon"}`;
          let importedSince = 0;
          try {
            importedSince = Number(localStorage.getItem(importKey) ?? 0) || 0;
          } catch {}
          const resumeEntries: { id: string; ms: number; season?: number; episode?: number; t?: number }[] = [];
          for (const i of libItems) {
            const mt = Date.parse(i._mtime ?? "");
            if (i.state?.timeOffset && i.state.timeOffset > 0) {
              const vid = i.state.video_id ?? "";
              const kitsuThreeSeg =
                /^(kitsu|mal|anilist|anidb):/.test(i._id) && vid.split(":").length === 3;
              const se = kitsuThreeSeg ? null : episodeFromVideoId(i.state.video_id);
              const s = i.state.season ?? (kitsuThreeSeg ? 1 : se?.season);
              const e = i.state.episode ?? (kitsuThreeSeg ? Number(vid.split(":")[2]) : se?.episode);
              const local = readResumeEntry(i._id, s, e);
              if (!local || (Number.isFinite(mt) && mt > local.t)) {
                resumeEntries.push({
                  id: i._id,
                  ms: i.state.timeOffset,
                  season: s,
                  episode: e,
                  t: Number.isFinite(mt) ? mt : undefined,
                });
              }
            }
            if ((i.removed && !i.temp) || trackedRef.current.has(i._id)) continue;
            trackedRef.current.add(i._id);
            if (!Number.isFinite(mt) || Date.now() - mt > 14 * 864e5) continue;
            if (importedSince > 0 && mt <= importedSince) continue;
            const offset = i.state?.timeOffset ?? 0;
            const duration = i.state?.duration ?? 0;
            const progress = duration > 0 ? offset / duration : 0;
            const flagged = (i.state?.flaggedWatched ?? 0) > 0;
            if (flagged || progress > 0.85) trackEvent(i._id, "watched", undefined, mt);
            else if (progress > 0.05) trackEvent(i._id, "play", undefined, mt);
            else if (!i.temp) trackEvent(i._id, "watchlist", undefined, mt);
          }
          saveResumeBatch(resumeEntries);
          try {
            localStorage.setItem(importKey, String(Date.now()));
          } catch {}
          void repairLibraryNames(authKey, libItems, user?._id ?? "", settings.tmdbKey);
        })
        .catch((e) => {
          console.error(e);
          if (!cancelled) markAnswered(`library-failed:${authKey}`);
        });
    };
    load();
    if (active) {
      const refresh = () => {
        if (document.visibilityState === "visible") load();
      };
      window.addEventListener("focus", refresh);
      document.addEventListener("visibilitychange", refresh);
      const poll = window.setInterval(() => {
        if (document.visibilityState === "visible") load();
      }, 30000);
      return () => {
        cancelled = true;
        window.removeEventListener("focus", refresh);
        document.removeEventListener("visibilitychange", refresh);
        window.clearInterval(poll);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [authKey, active, setItems, markAnswered]);

  const localCwVer = useSyncExternalStore(subscribeLocalCw, localCwVersion);
  const manualWatchedVer = useSyncExternalStore(subscribeManualWatched, manualWatchedVersion);
  const animeDetectVer = useDetectedAnimeVersion();
  const stremioWatchedIds = useMemo(() => {
    const s = new Set<string>();
    for (const i of items) if ((i.state?.flaggedWatched ?? 0) > 0) s.add(i._id);
    return s;
  }, [items]);
  const localCwItems = useMemo<LibraryItem[]>(
    () => listLocalCw().map((e) => ({
      _id: e.id,
      type: e.type,
      name: e.name,
      poster: e.poster,
      background: e.background,
      state: {
        timeOffset: e.positionMs,
        duration: e.durationMs,
        season: e.season,
        episode: e.episode,
        video_id:
          e.videoId ??
          (e.season != null && e.episode != null ? `${e.id}:${e.season}:${e.episode}` : undefined),
        flaggedWatched: e.durationMs > 0 && e.positionMs / e.durationMs >= 0.9 ? 1 : 0,
        lastWatched: new Date(e.t).toISOString(),
      },
      removed: false,
      temp: false,
      _ctime: new Date(e.t).toISOString(),
      _mtime: new Date(e.t).toISOString(),
      local: true,
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localCwVer],
  );
  const animeElsewhere = settings.animeOnlyInAnimeRoom;
  const localCw = useMemo(
    () => localCwItems.filter((i) => belongsInCw(i, animeElsewhere)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [localCwItems, animeElsewhere, cwVersion, animeDetectVer],
  );
  const continueWatching = useMemo(() => {
    const eligible = [...[...items, ...simklCw].filter((i) => belongsInCw(i, animeElsewhere)), ...localCw]
      .map((i) => ({ i, k: cwSortKey(i) }))
      .sort((a, b) => b.k - a.k)
      .map((e) => e.i);
    const seenId = new Set<string>();
    const seenName = new Set<string>();
    const out: typeof eligible = [];
    for (const i of eligible) {
      if (seenId.has(i._id)) continue;
      const name = cwNameKey(i);
      if (name && seenName.has(name)) continue;
      seenId.add(i._id);
      if (name) seenName.add(name);
      out.push(i);
      if (out.length >= 100) break;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, simklCw, localCw, cwVersion, animeElsewhere, animeDetectVer]);
  const resurfaceLibrary = useMemo(() => {
    const manual = manualWatchedLibraryItems();
    if (manual.length === 0) return items;
    const cwMemberIds = new Set(items.filter(isCwMember).map((i) => i._id));
    const usable = manual.filter((i) => !cwMemberIds.has(i._id));
    if (usable.length === 0) return items;
    const overrideIds = new Set(usable.map((i) => i._id));
    return [...items.filter((i) => !overrideIds.has(i._id)), ...usable];
  }, [items, manualWatchedVer]);
  useEffect(() => {
    if (!anilistOwner) return;
    let cancelled = false;
    const ids = continueWatching.filter((i) => /^(kitsu|mal|anilist):/.test(i._id)).map((i) => i._id);
    loadAnilistWatchedMap(ids)
      .then((m) => {
        if (!cancelled) setAnilistWatchedMap(m);
      })
      .catch(() => {})
      .finally(() => !cancelled && markAnswered(`anilist:${anilistOwner}`));
    return () => {
      cancelled = true;
    };
  }, [anilistOwner, continueWatching, setAnilistWatchedMap, markAnswered]);

  const cwNow = useCwAdvanceState(
    continueWatching,
    settings.tmdbKey,
    settings.cwAdvanceNext,
    resurfaceLibrary,
    settings.animeOnlyInAnimeRoom ? "exclude" : "all",
    manualWatchedVer,
    traktWatched,
    simklWatchedMap,
    anilistWatchedMap,
    simklStatusMap,
    animeDetectVer,
  );
  const { items: cwItems, loading: cwLoading } = useSteadyCw({
    scope: `${profileId}:${user?._id ?? (authKey ? "?" : "local")}`,
    live: cwNow.items,
    local: localCw,
    library: !authKey || libraryKnown,
    failed: answered.has(`library-failed:${authKey}`),
    complete:
      cwNow.settled &&
      (!traktOwner || answered.has(`trakt:${traktOwner}`)) &&
      (!simklOwner || (answered.has(`simkl:${simklOwner}`) && answered.has(`simkl-lists:${simklOwner}`))) &&
      (!anilistOwner || answered.has(`anilist:${anilistOwner}`)),
    version: `${cwVersion}|${localCwVer}|${manualWatchedVer}`,
  });

  useEffect(() => {
    void detectAnimeForCw(items);
  }, [items]);

  useEffect(() => {
    publishResumeStates(cwItems);
  }, [cwItems]);

  const onDismissCw = useCallback(
    (item: LibraryItem) => {
      if (item.manualWatched) dismissManualWatched(item._id);
      else if (item.local) clearLocalCw(item._id);
      else dismissCw(item, authKey);
    },
    [authKey],
  );

  const { items: favItems } = useMediaFavorites();
  const { items: localItems } = useLocalWatchlist();
  const personalRows = useMemo<HomeRow[]>(() => {
    const toMetas = (m: Map<string, MediaEntry>): Meta[] =>
      [...m.values()]
        .sort((a, b) => b.addedAt - a.addedAt)
        .map((e) => ({ id: e.id, type: e.type, name: e.name, poster: e.poster }));
    const out: HomeRow[] = [];
    if (favItems.size > 0) {
      out.push({ key: "harbor-favorites", type: "movie", name: "Favorites", metas: toMetas(favItems), page: 1, hasMore: false, noDedup: true });
    }
    if (localItems.size > 0) {
      out.push({ key: "harbor-watchlist", type: "movie", name: "My Watchlist", metas: toMetas(localItems), page: 1, hasMore: false, noDedup: true });
    }
    return out;
  }, [favItems, localItems]);

  const heroSourceRow = useMemo<HomeRow | null>(() => {
    const key = settings.homeRows.heroSource;
    if (!key) return null;
    const all = [...personalRows, ...traktRows, ...simklRows, ...letterboxdRows, ...rows, ...animeRows];
    const hit = all.find((r) => r.key === key);
    return hit && hit.metas.some((m) => m.background || m.poster) ? hit : null;
  }, [settings.homeRows.heroSource, personalRows, traktRows, simklRows, letterboxdRows, rows, animeRows]);

  const hero = useHomeHero(settings, { pool: heroPool, rows, animeRows, sourceRow: heroSourceRow });
  const heroSlidesRef = useRef(hero.slides);
  heroSlidesRef.current = hero.slides;

  const scrollRef = useRef<HTMLElement>(null);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);
  const scrollCb = useCallback((el: HTMLElement | null) => {
    (scrollRef as { current: HTMLElement | null }).current = el;
    setScrollEl(el);
  }, []);
  useScrollMemory("home", scrollRef, active);

  const { homeResetTick } = useView();
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [homeResetTick]);

  const displayed = useMemo(() => {
    const FIRST_PAGE = 20;
    const seen = new Set<string>();
    // Read when the rows change, not when the banner does: a new slide must not
    // make cards jump in rows that are already on screen.
    for (const s of heroSlidesRef.current) seen.add(s.meta.id);
    const isClassic = settings.homeMode === "classic";
    if (isClassic) {
      return { top10: [] as Meta[], top10Title: "", rest: rows };
    }
    const firstRow = rows[0];
    const firstRowHead = (firstRow?.metas ?? []).slice(0, FIRST_PAGE);
    const top10 = firstRowHead.filter((m) => typeof m.id === "string" && !seen.has(m.id)).slice(0, 10);
    for (const m of top10) seen.add(m.id);
    const rest: HomeRow[] = [];
    for (const row of rows.slice(1)) {
      const head = row.metas.slice(0, FIRST_PAGE);
      const tail = row.metas.slice(FIRST_PAGE);
      const filteredHead = row.noDedup ? head : head.filter((m) => !seen.has(m.id));
      if (!row.noDedup && filteredHead.length < 4) continue;
      for (const m of filteredHead) seen.add(m.id);
      rest.push({ ...row, metas: [...filteredHead, ...tail] });
    }
    return { top10, top10Title: firstRow?.name ?? "", rest };
  }, [rows, settings.homeMode]);

  const top10 = displayed.top10;
  const restRows = displayed.rest;

  const homeRowsCustom = settings.homeRows;

  const sourceRows = useMemo<HomeRow[]>(() => {
    const uniqueSources = new Map<string, SourceRow>();
    for (const sr of homeRowsCustom.customSources || []) {
      if (!uniqueSources.has(sr.id)) uniqueSources.set(sr.id, sr);
    }
    return Array.from(uniqueSources.values()).map((sr) => ({
      key: `source-${sr.id}`,
      type: "movie",
      name: sr.title,
      metas: [],
      page: 1,
      hasMore: false,
      sourceRow: sr,
      noDedup: true,
    }));
  }, [homeRowsCustom.customSources]);

  const pinnedRows = usePinnedRows();
  // Home shows a few collections, placed with the rows they belong to: film &
  // series collections spaced through the film & series rows, the anime
  // collection right before the anime rows. Everything else is in Collections.
  const [nuvioPresets, setNuvioPresets] = useState<SourceRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    void loadNuvioPresets().then((r) => !cancelled && setNuvioPresets(r));
    return () => {
      cancelled = true;
    };
  }, []);
  const homePreset = useCallback(
    (id: string): HomeRow | null => {
      if (settings.homeMode === "classic") return null;
      const sr = nuvioPresets.find((p) => p.id === id);
      if (!sr) return null;
      return { key: sr.id, type: "movie", name: sr.title, metas: [], page: 1, hasMore: false, sourceRow: sr, noDedup: true };
    },
    [nuvioPresets, settings.homeMode],
  );

  const animeKeys = useMemo(() => new Set(animeRows.map((r) => r.key)), [animeRows]);
  const allCustomizableRows = useMemo(() => {
    const filmRows = mergeSameNameRows([...personalRows, ...traktRows, ...simklRows, ...letterboxdRows, ...restRows]);
    return [...sourceRows, ...pinnedRows, ...filmRows, ...mergeSameNameRows(animeRows), ...mergeSameNameRows(arabicRows)];
  }, [sourceRows, pinnedRows, arabicRows, personalRows, traktRows, simklRows, letterboxdRows, restRows, animeRows]);
  const visibleRows = useMemo(
    () => applyHomeRowCustomization(allCustomizableRows, homeRowsCustom, false),
    [allCustomizableRows, homeRowsCustom],
  );
  const filmCollections = useMemo(
    () => ["nuvio-discover", "nuvio-genres", "nuvio-moods", "nuvio-based-on"].map(homePreset).filter((r): r is HomeRow => !!r),
    [homePreset],
  );
  // The anime collection, anime genres and anime moods: the first right
  // before the anime rows, the other two spread between them.
  const animeCollections = useMemo(
    () =>
      settings.hideContent.anime
        ? []
        : ["nuvio-anime", "nuvio-anime-genres", "nuvio-anime-moods"].map(homePreset).filter((r): r is HomeRow => !!r),
    [homePreset, settings.hideContent.anime],
  );
  const arabicKeys = useMemo(() => new Set(arabicRows.map((r) => r.key)), [arabicRows]);
  const editRows = useMemo(
    () => applyHomeRowCustomization(allCustomizableRows, homeRowsCustom, true),
    [allCustomizableRows, homeRowsCustom],
  );
  const orderKeys = useMemo(
    () => effectiveOrder(editRows, homeRowsCustom),
    [editRows, homeRowsCustom],
  );

  const mutateHomeRows = useCallback(
    (next: HomeRowCustomization) => update({ homeRows: next }),
    [update],
  );
  const handleMove = useCallback(
    (key: string, delta: -1 | 1) =>
      mutateHomeRows(moveRow(homeRowsCustom, editRows, key, delta)),
    [homeRowsCustom, editRows, mutateHomeRows],
  );
  const handleToggleHidden = useCallback(
    (key: string) => mutateHomeRows(toggleRowHidden(homeRowsCustom, key)),
    [homeRowsCustom, mutateHomeRows],
  );
  const handleRename = useCallback(
    (key: string, label: string) => mutateHomeRows(renameRow(homeRowsCustom, key, label)),
    [homeRowsCustom, mutateHomeRows],
  );
  const handleToggleNumerals = useCallback(
    (key: string) => mutateHomeRows(toggleRowNumerals(homeRowsCustom, key)),
    [homeRowsCustom, mutateHomeRows],
  );
  const handleToggleHero = useCallback(
    (key: string) => mutateHomeRows(toggleHeroSource(homeRowsCustom, key)),
    [homeRowsCustom, mutateHomeRows],
  );

  const handleSaveCustomSources = useCallback((newSources: SourceRow[]) => {
    const existing = homeRowsCustom.customSources || [];
    const next = [...existing];
    for (const ns of newSources) {
      const idx = next.findIndex((s) => s.id === ns.id);
      if (idx >= 0) {
        next[idx] = ns;
      } else {
        next.push(ns);
      }
    }
    mutateHomeRows({ ...homeRowsCustom, customSources: next });
  }, [homeRowsCustom, mutateHomeRows]);

  const handleDeleteCustomSource = useCallback((key: string) => {
    const id = key.replace(/^source-/, "");
    mutateHomeRows({
      ...homeRowsCustom,
      customSources: (homeRowsCustom.customSources || []).filter((sr) => sr.id !== id),
    });
  }, [homeRowsCustom, mutateHomeRows]);

  const handleEditFolderImages = useCallback((sourceId: string, folderId: string, coverImageUrl: string, focusGifUrl: string) => {
    mutateHomeRows({
      ...homeRowsCustom,
      customSources: (homeRowsCustom.customSources || []).map((sr) => {
        if (sr.id !== sourceId) return sr;
        return {
          ...sr,
          folders: sr.folders.map((f) => {
            if (f.id !== folderId) return f;
            return { ...f, coverImageUrl: coverImageUrl || null, focusGifUrl: focusGifUrl || null };
          }),
        };
      }),
    });
  }, [homeRowsCustom, mutateHomeRows]);

  return (
    <main
      ref={scrollCb}
      className="flex-1 overflow-y-auto overflow-x-hidden px-5 pt-24 pb-14 sm:px-8 lg:px-12 lg:pt-28"
    >
      <ScrollRootContext.Provider value={scrollEl}>
        <div data-tauri-drag-region className="relative flex flex-col gap-12">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30">
            <div className="pointer-events-auto flex flex-col gap-3">
              <TmdbNudge suppress={settings.homeMode === "classic"} />
              <ThmanyahNudge />
            </div>
          </div>
          {editMode && (
            <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
              <div className="pointer-events-auto rounded-xl border border-edge-soft bg-canvas/95 px-3 py-2 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.75)]">
                <CustomizeBar
                  editMode={editMode}
                  customization={homeRowsCustom}
                  onToggleEdit={() => setEditMode((v) => !v)}
                  onReset={() => mutateHomeRows(resetHomeRows())}
                  onAddSource={() => setAddSourceModalOpen(true)}
                />
              </div>
            </div>
          )}
          {settings.homeMode !== "classic" && !homeRowsCustom.hidden.includes("hero") && (
            <div
              data-scroll-anchor="hero"
              className={`relative ${settings.heroFull ? "-mt-24 lg:-mt-28 -mb-12 harbor-hero-full" : ""}`}
            >
              {editMode && (
                <PinnedRowControls
                  label={t("Featured hero")}
                  hidden={false}
                  onToggleHidden={() => handleToggleHidden("hero")}
                />
              )}
              <HeroCarousel
                key={hero.key}
                slides={hero.slides}
                full={settings.heroFull}
                fullQuality={settings.heroFullQuality}
              />
              {!editMode && (
                <div className="pointer-events-none absolute -bottom-3 end-5 z-20 flex justify-end [&>*]:pointer-events-auto">
                  <CustomizeBar
                    editMode={editMode}
                    customization={homeRowsCustom}
                    onToggleEdit={() => setEditMode((v) => !v)}
                    onReset={() => mutateHomeRows(resetHomeRows())}
                  />
                </div>
              )}
            </div>
          )}
          {editMode && homeRowsCustom.hidden.includes("hero") && (
            <PinnedRowControls
              label={t("Featured hero")}
              hidden
              onToggleHidden={() => handleToggleHidden("hero")}
            />
          )}
          {!editMode && settings.homeMode !== "classic" && homeRowsCustom.hidden.includes("hero") && (
            <div className="pointer-events-none absolute end-5 top-0 z-20 [&>*]:pointer-events-auto">
              <CustomizeBar
                editMode={editMode}
                customization={homeRowsCustom}
                onToggleEdit={() => setEditMode((v) => !v)}
                onReset={() => mutateHomeRows(resetHomeRows())}
              />
            </div>
          )}
          <div data-scroll-anchor="cw">
            <CWSection
              signedIn={!!authKey}
              loading={cwLoading}
              items={cwItems}
              watchedSet={traktWatched}
              onDismiss={onDismissCw}
            />
          </div>
          {settings.homeMode !== "classic" && top10.length >= 10 && !homeRowsCustom.hidden.includes("top10") && (
            <div data-scroll-anchor="top10">
              {editMode && (
                <PinnedRowControls
                  label={t("Top 10 Trending This Week")}
                  hidden={false}
                  onToggleHidden={() => handleToggleHidden("top10")}
                />
              )}
              <Row
                title={rows[0].name.toLowerCase().includes("top") ? t(rows[0].name) : t("Top 10 {name}", { name: t(rows[0].name) })}
                min={240}
                shape="rank"
              >
                {top10.map((m, i) => (
                  <TopRankCard key={m.id} meta={m} rank={i + 1} />
                ))}
              </Row>
            </div>
          )}
          {editMode && settings.homeMode !== "classic" && top10.length >= 10 && homeRowsCustom.hidden.includes("top10") && (
            <PinnedRowControls
              label={t("Top 10 Trending This Week")}
              hidden
              onToggleHidden={() => handleToggleHidden("top10")}
            />
          )}
          {rows.length === 0 && traktRows.length === 0 && simklRows.length === 0 && animeRows.length === 0 && arabicRows.length === 0 ? (
            Array.from({ length: 7 }).map((_, i) => <RowSkeleton key={`skel-${i}`} />)
          ) : (
            <CustomizableRows
              rows={editMode ? editRows : visibleRows}
              filmCollections={filmCollections}
              animeCollections={animeCollections}
              animeKeys={animeKeys}
              arabicKeys={arabicKeys}
              editMode={editMode}
              customization={homeRowsCustom}
              orderKeys={orderKeys}
              onMove={handleMove}
              onToggleHidden={handleToggleHidden}
              onRename={handleRename}
              onToggleNumerals={handleToggleNumerals}
              onToggleHero={handleToggleHero}
              onLoadMore={loadMore}
              onDeleteCustomSource={handleDeleteCustomSource}
              onEditFolderImages={handleEditFolderImages}
              hideWatched={settings.hideWatchedInCatalogs}
              watchedSet={traktWatched}
              localWatched={localWatched}
              stremioWatched={stremioWatchedIds}
              homeLanguages={settings.homeLanguages}
            />
          )}
        </div>
      </ScrollRootContext.Provider>
      <BackToTop scrollRef={scrollRef} />

      <AddSourceModal
        isOpen={isAddSourceModalOpen}
        onClose={() => setAddSourceModalOpen(false)}
        onSave={handleSaveCustomSources}
      />
    </main>
  );
}

/** Rows with the same name (two "IMDB" rows from a movie and a series
 *  catalog, say) become one row with both lists woven together. */
function mergeSameNameRows(rows: HomeRow[]): HomeRow[] {
  const out: HomeRow[] = [];
  const at = new Map<string, number>();
  for (const row of rows) {
    const name = row.name.trim().toLowerCase();
    const i = row.sourceRow || !name ? undefined : at.get(name);
    if (i == null) {
      if (!row.sourceRow && name) at.set(name, out.length);
      out.push(row);
      continue;
    }
    const a = out[i];
    const seen = new Set<string>();
    const metas: Meta[] = [];
    const longest = Math.max(a.metas.length, row.metas.length);
    for (let k = 0; k < longest; k++) {
      for (const m of [a.metas[k], row.metas[k]]) {
        if (m && !seen.has(m.id)) {
          seen.add(m.id);
          metas.push(m);
        }
      }
    }
    out[i] = { ...a, metas, hasMore: a.hasMore || row.hasMore };
  }
  return out;
}

function PinnedRowControls({
  label,
  hidden,
  onToggleHidden,
}: {
  label: string;
  hidden: boolean;
  onToggleHidden: () => void;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-edge-soft/60 bg-elevated/40 px-4 py-2">
      <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
        <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] uppercase tracking-[0.16em] text-accent">
          {t("Pinned")}
        </span>
        {label}
        {hidden && <span className="text-[11.5px] font-normal text-ink-subtle">{t("· currently hidden")}</span>}
      </span>
      <button
        type="button"
        onClick={onToggleHidden}
        className="h-8 rounded-md border border-edge-soft/60 bg-canvas/70 px-3 text-[12px] font-medium text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
      >
        {hidden ? t("Show") : t("Hide")}
      </button>
    </div>
  );
}
