import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MOVIE_GENRES } from "@/lib/feed/tags";
import { useParental } from "@/lib/parental";
import { searchAll, searchCinemeta, searchLiveTvChannels, type SearchResults } from "@/lib/search";
import { searchAddonCatalogs, searchAddonGroups, mergeMetas } from "@/lib/search-addons";
import { searchAddonIndex } from "@/lib/search-addon-index";
import { gatherCatalogAddons, type Addon } from "@/lib/addons";
import type { Meta } from "@/lib/cinemeta";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings";
import { animeNamed, inEnglish, searchAnime } from "@/lib/search-anime";
import { answersSearch, isCalled } from "@/lib/search-relevance";
import { eventToBinding } from "@/lib/hotkeys";
import { useAskAgain } from "@/lib/use-ask-again";
import { useEscape } from "@/lib/use-escape";

type SearchState = {
  open: boolean;
  query: string;
  results: SearchResults | null;
  status: "idle" | "typing" | "loading" | "done";
  recent: string[];
  /** Nothing was found because nobody could be asked. */
  failed: boolean;
};

type SearchValue = SearchState & {
  setOpen: (open: boolean) => void;
  setQuery: (q: string) => void;
  clear: () => void;
  recordRecent: (q: string) => void;
  removeRecent: (q: string) => void;
  clearRecent: () => void;
  retry: () => void;
};

const Ctx = createContext<SearchValue | null>(null);
const RECENT_KEY = "harbor.search.recent";
const MAX_RECENT = 8;
/** "Nothing found" is said once everyone has answered, or after this long. */
const LAST_ANSWER_MS = 8000;

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecent(items: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, MAX_RECENT)));
  } catch {
    /* noop */
  }
}

const animeMatch = (meta: Meta): SearchResults["topMatch"] => ({
  kind: meta.type === "movie" ? "movie" : "series",
  meta,
  popularity: 0,
  backdrop: meta.background,
  overview: meta.description,
  voteAverage: Number(meta.imdbRating ?? 0),
});

/** Whether a search has found anything to show. */
export const hasAny = (r: SearchResults) =>
  !!r.topMatch ||
  [r.people, r.movies, r.series, r.liveTv, r.anime, r.addons, r.addonGroups].some((list) => list.length > 0);

export function SearchProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings();
  const { authKey } = useAuth();
  const { hiddenTabs } = useParental();
  const [open, setOpen] = useState(false);
  const [query, setQueryState] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [status, setStatus] = useState<SearchState["status"]>("idle");
  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const debounceRef = useRef<number | null>(null);
  const reqIdRef = useRef(0);
  const { failed, setFailed, again, retry } = useAskAgain();
  const addonsRef = useRef<{ key: string | null; addons: Addon[] } | null>(null);
  const ensureAddons = useCallback(async (): Promise<Addon[]> => {
    if (addonsRef.current && addonsRef.current.key === authKey) return addonsRef.current.addons;
    const a = await gatherCatalogAddons(authKey).catch(() => [] as Addon[]);
    addonsRef.current = { key: authKey, addons: a };
    return a;
  }, [authKey]);

  useEffect(() => {
    const onAddonsChanged = () => {
      addonsRef.current = null;
    };
    window.addEventListener("harbor:addons-changed", onAddonsChanged);
    return () => window.removeEventListener("harbor:addons-changed", onAddonsChanged);
  }, []);

  const excludeGenres = useMemo(() => {
    const ids: number[] = [];
    if (hiddenTabs.anime) ids.push(MOVIE_GENRES.Animation);
    return ids;
  }, [hiddenTabs.anime]);

  useEffect(() => setFailed(false), [query, setFailed]);

  useEffect(() => {
    const trimmed = query.trim();
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (!trimmed) {
      setResults(null);
      setStatus("idle");
      return;
    }
    setStatus("typing");
    const animeAllowed = !hiddenTabs.anime;
    const liveTvAllowed = !hiddenTabs.liveTv && settings.iptvPlaylists.length > 0;
    debounceRef.current = window.setTimeout(() => {
      const id = ++reqIdRef.current;
      setStatus("loading");
      const liveTv = liveTvAllowed ? searchLiveTvChannels(trimmed, settings.iptvPlaylists) : [];
      const named = animeAllowed ? animeNamed(trimmed) : Promise.resolve([]);
      // An anime called exactly what is typed is the best answer, unless TMDB has
      // one of that name too. It is waited for: a result does not turn into another.
      const tmdbPromise = Promise.all([
        searchAll(settings.tmdbKey, trimmed, { excludeGenres }),
        Promise.race([named, new Promise<[]>((none) => window.setTimeout(none, 1500, []))]),
      ]).then(([found, [hit]]) =>
        hit && isCalled(hit.names[0], trimmed) && !(found.topMatch && isCalled(found.topMatch.meta.name, trimmed))
          ? { ...found, topMatch: animeMatch(hit.meta) }
          : found,
      );
      // Arabic typed in: TMDB understands it, but Cinemeta, anime and most addon
      // catalogs only know English names, so they get the English translation.
      const latinQuery = inEnglish(trimmed);
      const animePromise = animeAllowed ? searchAnime(trimmed, latinQuery, named) : Promise.resolve([]);
      const addonsP = ensureAddons();
      const addonPromise = Promise.all([addonsP, latinQuery])
        .then(([a, q]) => searchAddonCatalogs(a, q))
        .catch(() => ({ movies: [], series: [] }));
      const addonGroupsPromise = Promise.all([addonsP, latinQuery])
        .then(([a, q]) => searchAddonGroups(a, q))
        .catch(() => []);
      let cinemetaAnswered = false;
      const cinemetaPromise = latinQuery
        .then((q) => searchCinemeta(q))
        .then((r) => ((cinemetaAnswered = true), r))
        .catch(() => ({ movies: [], series: [] }));
      let tmdbResult: Awaited<typeof tmdbPromise> | null = null;
      let translated: string | null = null;
      void latinQuery.then((q) => {
        translated = q === trimmed ? null : q;
      });
      const acc = {
        anime: [] as Awaited<typeof animePromise>,
        addon: { movies: [], series: [] } as Awaited<typeof addonPromise>,
        cine: { movies: [], series: [] } as Awaited<typeof cinemetaPromise>,
        groups: [] as Awaited<typeof addonGroupsPromise>,
      };
      const publish = () => {
        if (id !== reqIdRef.current || !tmdbResult) return;
        // With nothing from TMDB, what the others found is better than an empty page.
        const strict = tmdbResult.movies.length + tmdbResult.series.length > 0;
        const answers = (...names: string[]) => !strict || !translated || names.some((n) => answersSearch(n, trimmed, translated!));
        const fit = (metas: Meta[]) => metas.filter((m) => answers(m.name));
        const mergedMovies = mergeMetas(mergeMetas(tmdbResult.movies, fit(acc.addon.movies)), fit(acc.cine.movies));
        const mergedSeries = mergeMetas(mergeMetas(tmdbResult.series, fit(acc.addon.series)), fit(acc.cine.series));
        const shown = new Set<string>([...mergedMovies, ...mergedSeries].map((m) => m.id));
        const dedupedGroups = acc.groups
          .map((g) => ({ ...g, metas: fit(g.metas).filter((m) => !shown.has(m.id)) }))
          .filter((g) => g.metas.length > 0);
        const found = {
          ...tmdbResult,
          movies: mergedMovies,
          series: mergedSeries,
          liveTv,
          anime: acc.anime.filter((a) => answers(...a.names)),
          addonGroups: dedupedGroups,
          addons: searchAddonIndex(trimmed),
        };
        setResults(found);
        if (hasAny(found)) setStatus("done");
      };
      void tmdbPromise.then((r) => {
        tmdbResult = r;
        publish();
      }, () => {});
      const everyone = Promise.allSettled([tmdbPromise, animePromise, addonPromise, cinemetaPromise, addonGroupsPromise]);
      const conclude = () => {
        if (id !== reqIdRef.current) return;
        setStatus("done");
        setFailed(!cinemetaAnswered && (!tmdbResult || tmdbResult.unanswered || !settings.tmdbKey));
      };
      void Promise.race([everyone, new Promise((late) => window.setTimeout(late, LAST_ANSWER_MS))]).then(conclude);
      // An answer can still come after that.
      void everyone.then(conclude);
      void animePromise.then((a) => {
        acc.anime = a;
        publish();
      });
      void addonPromise.then((a) => {
        acc.addon = a;
        publish();
      });
      void cinemetaPromise.then((c) => {
        acc.cine = c;
        publish();
      });
      void addonGroupsPromise.then((g) => {
        acc.groups = g;
        publish();
      });
    }, 180);
  }, [query, settings.tmdbKey, settings.iptvPlaylists, excludeGenres, hiddenTabs.anime, hiddenTabs.liveTv, authKey, again, setFailed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ctrl+k", "meta+k"].includes(eventToBinding(e))) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEscape(open, () => setOpen(false));

  const setQuery = useCallback((q: string) => setQueryState(q), []);

  const clear = useCallback(() => {
    setQueryState("");
    setResults(null);
    setStatus("idle");
  }, []);

  const recordRecent = useCallback((q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setRecent((prev) => {
      const next = [trimmed, ...prev.filter((p) => p.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_RECENT);
      saveRecent(next);
      return next;
    });
  }, []);

  const removeRecent = useCallback((q: string) => {
    setRecent((prev) => {
      const next = prev.filter((p) => p !== q);
      saveRecent(next);
      return next;
    });
  }, []);

  const clearRecent = useCallback(() => {
    setRecent([]);
    saveRecent([]);
  }, []);

  const value = useMemo(
    () => ({ open, setOpen, query, setQuery, results, status, recent, failed, clear, recordRecent, removeRecent, clearRecent, retry }),
    [open, query, results, status, recent, failed, setQuery, clear, recordRecent, removeRecent, clearRecent, retry],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSearch(): SearchValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSearch outside SearchProvider");
  return v;
}
