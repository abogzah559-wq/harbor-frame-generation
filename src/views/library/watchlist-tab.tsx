import { useCallback, useEffect, useMemo, useState } from "react";
import { NoAnswer } from "@/components/no-answer";
import { useSettings } from "@/lib/settings";
import { type Meta } from "@/lib/cinemeta";
import { isBookmarked, libraryMetaType, type LibraryItem } from "@/lib/stremio";
import { fetchWatchlist } from "@/lib/trakt/watchlist";
import { useTrakt } from "@/lib/trakt/provider";
import { traktItemToMeta } from "@/lib/trakt/to-meta";
import type { TraktItem } from "@/lib/trakt/types";
import { listedIds, type LocalEntry, readLocalEntries, subscribeWatchlist, unsave, unsavedSince, withKnownIds } from "@/lib/watchlist";
import { titleKey } from "@/lib/title-key";
import { useT } from "@/lib/i18n";
import {
  applyFilter,
  countByType,
  EmptyWatchlist,
  FilterBar,
  GroupedGrid,
  groupByDate,
  LoadingGrid,
  parseTs,
  SortControl,
  sortedGroups,
  type TypeKey,
  type WatchlistMerged,
} from "./shared";
import { useStremioLibrary } from "./use-stremio-library";

/** A list as it was at the time `asked`. */
type Asked<T> = { items: T[]; asked: number };
const NOTHING = { items: [], asked: 0 };

export function WatchlistTab() {
  const tr = useT();
  const { settings } = useSettings();
  const { isConnected: traktConnected } = useTrakt();
  const stremioList = useStremioLibrary();
  const [traktList, setTraktList] = useState<Asked<TraktItem>>(NOTHING);
  const [localEntries, setLocalEntries] = useState<LocalEntry[]>(() => readLocalEntries());
  const [traktStatus, setTraktStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    const tick = () => setLocalEntries(readLocalEntries());
    window.addEventListener("storage", tick);
    const unsub = subscribeWatchlist(tick);
    return () => {
      window.removeEventListener("storage", tick);
      unsub();
    };
  }, []);

  const handleRemove = useCallback(
    (entry: WatchlistMerged) => unsave({ ...entry.meta, altIds: entry.ids }),
    [],
  );

  useEffect(() => {
    if (!traktConnected) {
      setTraktList(NOTHING);
      setTraktStatus("idle");
      return;
    }
    let cancelled = false;
    setTraktStatus("loading");
    const asked = Date.now();
    fetchWatchlist()
      .then((items) => {
        if (!cancelled) {
          setTraktList({ items, asked });
          setTraktStatus("ready");
        }
      })
      .catch(() => {
        if (!cancelled) setTraktStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [traktConnected, stremioList.again]);

  // `localEntries` is a new list whenever a title is saved or un-saved.
  const stremio = useMemo(
    () => stremioList.items.filter((i) => !unsavedSince([i._id], stremioList.asked)),
    [localEntries, stremioList.items, stremioList.asked],
  );
  const trakt = useMemo(
    () => traktList.items.filter((i) => !unsavedSince(listedIds(i), traktList.asked)),
    [localEntries, traktList],
  );
  const merged = useMemo(
    () => mergeWatchlist(localEntries, filterLibrary(stremio, settings.libraryBookmarkedOnly), trakt),
    [localEntries, stremio, trakt, settings.libraryBookmarkedOnly],
  );
  const inStremio = useMemo(() => stremio.filter(isBookmarked).length, [stremio]);

  const [type, setType] = useState<TypeKey>("all");
  const [query, setQuery] = useState("");
  const [flat, setFlat] = useState(() => localStorage.getItem("harbor.watchlist.flat") === "1");
  const toggleFlat = useCallback(() => {
    setFlat((v) => {
      const next = !v;
      try {
        localStorage.setItem("harbor.watchlist.flat", next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);
  const counts = useMemo(() => countByType(merged), [merged]);
  const visible = useMemo(() => applyFilter(merged, type, query), [merged, type, query]);

  const subtitle = (() => {
    const parts: string[] = [];
    if (traktConnected)
      parts.push(
        traktStatus === "loading" ? tr("Syncing Trakt…") : tr("{n} on Trakt", { n: trakt.length }),
      );
    else parts.push(tr("Connect Trakt in Settings to sync"));
    parts.push(tr("{n} saved on this device", { n: localEntries.length }));
    if (inStremio > 0) parts.push(tr("{n} in your Stremio library", { n: inStremio }));
    return parts.join(" · ");
  })();

  return (
    <section className="flex flex-col gap-4">
      {merged.length > 0 && (
        <FilterBar
          type={type}
          setType={setType}
          query={query}
          setQuery={setQuery}
          counts={counts}
          trailing={
            <>
              <SortControl />
              {settings.librarySort === "recent" && (
                <ViewModeToggle flat={flat} onToggle={toggleFlat} />
              )}
            </>
          }
        />
      )}
      {merged.length > 0 && <p className="text-body text-ink-muted">{subtitle}</p>}
      {merged.length === 0 && (stremioList.loading || traktStatus === "loading") ? (
        <LoadingGrid />
      ) : merged.length === 0 && (stremioList.failed || traktStatus === "error") ? (
        <NoAnswer onRetry={stremioList.retry} />
      ) : merged.length === 0 ? (
        <EmptyWatchlist connected={traktConnected} />
      ) : visible.length === 0 ? (
        <p className="empty-note">
          {tr("No matches for these filters.")}
        </p>
      ) : settings.librarySort !== "recent" ? (
        <GroupedGrid groups={sortedGroups(visible, settings.librarySort)} onRemove={handleRemove} />
      ) : flat ? (
        <GroupedGrid
          groups={[{ label: "Everything", items: [...visible].sort((a, b) => (b.date ?? -Infinity) - (a.date ?? -Infinity)) }]}
          onRemove={handleRemove}
        />
      ) : (
        <GroupedGrid groups={groupByDate(visible)} onRemove={handleRemove} />
      )}
    </section>
  );
}

function ViewModeToggle({ flat, onToggle }: { flat: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <div className="flex items-center gap-1 rounded-full bg-elevated/40 p-0.5 ring-1 ring-edge-soft/60">
      <button
        onClick={() => flat && onToggle()}
        className={`chip chip-quiet ${!flat ? "chip-on" : ""}`}
      >
        {t("Grouped")}
      </button>
      <button
        onClick={() => !flat && onToggle()}
        className={`chip chip-quiet ${flat ? "chip-on" : ""}`}
      >
        {t("One list")}
      </button>
    </div>
  );
}

function filterLibrary(items: LibraryItem[], bookmarkedOnly: boolean): LibraryItem[] {
  return items.filter((i) => {
    if (i.removed) return false;
    if (i.state?.flaggedWatched === 1) return false;
    if ((i.state?.timeOffset ?? 0) > 0) return false;
    if (bookmarkedOnly && i.temp) return false;
    return true;
  });
}

type Listed = WatchlistMerged & { ids: string[] };

const kindOf = (id: string) => id.replace(/\d+$/, "");

/** Titles with one name share a card and are removed together, unless they have
 *  different ids of the same kind: two films can share a name. */
function isSameTitle(card: Listed, ids: Set<string>): boolean {
  const own = withKnownIds(card.ids);
  const kinds = new Set([...own].map(kindOf));
  return [...ids].some((id) => own.has(id)) || ![...ids].some((id) => kinds.has(kindOf(id)));
}

export function mergeWatchlist(
  localEntries: LocalEntry[],
  stremio: LibraryItem[],
  trakt: TraktItem[],
): WatchlistMerged[] {
  const cards: Listed[] = [];
  const byName = new Map<string, Listed[]>();
  const cardFor = (name: string, ids: string[]) => {
    const known = withKnownIds(ids);
    return byName.get(name)?.find((card) => isSameTitle(card, known));
  };
  const join = (card: Listed, ids: string[]) => void (card.ids = [...new Set([...card.ids, ...ids])]);
  const add = (name: string, card: Listed) => {
    cards.push(card);
    byName.set(name, [...(byName.get(name) ?? []), card]);
  };
  for (const item of stremio) {
    const meta: Meta = {
      id: item._id,
      type: libraryMetaType(item.type),
      name: item.name,
      poster: item.poster,
      background: item.background,
    };
    const name = `${item.type}:${titleKey(item.name ?? "")}`;
    const entry: Listed = { key: item._id, meta, date: parseTs(item._mtime), ids: [item._id] };
    const card = cardFor(name, entry.ids);
    if (!card) add(name, entry);
    // The film sites know more of a title under its imdb id.
    else if (entry.meta.id.startsWith("tt") && !card.meta.id.startsWith("tt")) Object.assign(card, { ...entry, ids: [...entry.ids, ...card.ids] });
    else join(card, entry.ids);
  }
  for (const t of trakt) {
    const m = traktItemToMeta(t);
    if (!m) continue;
    const name = `${m.type}:${titleKey(m.name ?? "")}`;
    const ids = [...new Set([m.id, ...listedIds(t)])];
    const card = cardFor(name, ids);
    if (card) join(card, ids);
    else add(name, { key: m.id, meta: m, date: parseTs(t.contextDate), ids });
  }
  for (const e of localEntries) {
    const ids = e.imdbId ? [e.id, e.imdbId] : [e.id];
    const name = e.name ? `${e.type}:${titleKey(e.name)}` : `local:${e.id}`;
    const card = cards.find((c) => c.meta.id === e.id) ?? cardFor(name, ids);
    if (card) join(card, ids);
    else add(name, { key: e.id, meta: { id: e.id, type: e.type, name: e.name || e.id, poster: e.poster }, date: e.addedAt || null, ids });
  }
  return cards;
}
