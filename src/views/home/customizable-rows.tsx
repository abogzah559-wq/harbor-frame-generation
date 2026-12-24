import { useEffect, useMemo, useRef, useState } from "react";
import { LazyMount } from "@/components/lazy-mount";
import { PickCard } from "@/components/pick-card";
import { Row } from "@/components/row";
import { RowTitle } from "@/components/row-title";
import { CustomSourcesRow } from "@/components/custom-sources-row";
import { TopRankCard } from "@/components/top-rank-card";
import { rowNameNow } from "@/lib/row-names";
import type { HomeRowCustomization } from "@/lib/home-customization";
import { pageWidth, POSTER_BASE, rowLayout } from "@/lib/row-layout";
import { useView } from "@/lib/view";
import type { HomeRow } from "./home-types";
import { RowControls } from "./row-controls";
import { rowLines } from "./row-lines";
import { watchTitleKey, type WatchedSet } from "@/lib/playback-history";
import { useSettings } from "@/lib/settings";

function metaTitleKey(meta: { id?: string }): string | null {
  const id = meta.id;
  if (!id) return null;
  if (/^tt\d+$/.test(id)) return `imdb:${id}`;
  if (id.startsWith("tmdb:")) {
    const num = Number(id.split(":")[2]);
    if (Number.isFinite(num)) return `tmdb:${num}`;
  }
  return null;
}

function isUnreleased(m: { releaseDate?: string; releaseInfo?: string }): boolean {
  if (m.releaseDate) {
    const t = Date.parse(m.releaseDate);
    if (!Number.isNaN(t)) return t > Date.now();
  }
  const yr = m.releaseInfo ? Number.parseInt(m.releaseInfo.slice(0, 4), 10) : NaN;
  if (!Number.isNaN(yr)) return yr > new Date().getFullYear();
  return false;
}

/** The columns of a full row of posters, which every row on the page shares. */
function useColumns(scale: number) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(pageWidth);
  useEffect(() => {
    const seen = new ResizeObserver(([entry]) => entry.contentRect.width > 0 && setWidth(entry.contentRect.width));
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  return { box, layout: useMemo(() => rowLayout(width, POSTER_BASE * scale, "portrait"), [width, scale]) };
}

export function CustomizableRows({
  rows,
  editMode,
  customization,
  orderKeys,
  onMove,
  onToggleHidden,
  onRename,
  onToggleNumerals,
  onToggleHero,
  onLoadMore,
  onDeleteCustomSource,
  onEditFolderImages,
  hideWatched,
  watchedSet,
  localWatched,
  stremioWatched,
  homeLanguages,
  filmCollections,
  animeCollections,
  animeKeys,
  arabicKeys,
}: {
  rows: HomeRow[];
  editMode: boolean;
  customization: HomeRowCustomization;
  orderKeys: string[];
  onMove: (key: string, delta: -1 | 1) => void;
  onToggleHidden: (key: string) => void;
  onRename: (key: string, label: string) => void;
  onToggleNumerals: (key: string) => void;
  onToggleHero?: (key: string) => void;
  onLoadMore: (key: string) => void;
  onDeleteCustomSource?: (key: string) => void;
  onEditFolderImages?: (sourceId: string, folderId: string, cover: string, gif: string) => void;
  hideWatched?: boolean;
  watchedSet?: Set<string>;
  localWatched?: WatchedSet;
  stremioWatched?: Set<string>;
  homeLanguages?: string[];
  /** collections to place between the rows that end up on screen */
  filmCollections?: HomeRow[];
  animeCollections?: HomeRow[];
  animeKeys?: Set<string>;
  arabicKeys?: Set<string>;
}) {
  const { openGrid } = useView();
  const { settings } = useSettings();
  const { box, layout } = useColumns(settings.posterScale);
  const hideUnreleased = settings.hideUnreleased;
  const watchedTitleKeys = useMemo(() => {
    const out = new Set<string>();
    if (!watchedSet) return out;
    for (const k of watchedSet) {
      const parts = k.split(":");
      if (parts.length >= 2) out.add(`${parts[0]}:${parts[1]}`);
    }
    return out;
  }, [watchedSet]);
  const isWatched = (m: { id: string; name?: string }) => {
    if (stremioWatched?.has(m.id)) return true;
    const key = metaTitleKey(m);
    if (key != null && watchedTitleKeys.has(key)) return true;
    if (localWatched) {
      if (localWatched.ids.has(m.id)) return true;
      const tk = watchTitleKey(m.name);
      if (tk && localWatched.titles.has(tk)) return true;
    }
    return false;
  };
  const metasOf = (row: HomeRow) => {
    let metas = row.metas.filter((m) => typeof m.id === "string");
    if (homeLanguages && homeLanguages.length > 0) {
      metas = metas.filter((m) => !m.originalLanguage || homeLanguages.includes(m.originalLanguage));
    }
    if (hideWatched) metas = metas.filter((m) => !isWatched(m));
    if (hideUnreleased) metas = metas.filter((m) => !isUnreleased(m));
    return metas;
  };
  const isRanked = (row: HomeRow, count: number) => (customization.numerals ?? []).includes(row.key) && count >= 10;
  // Collections go between rows that are really on screen: one after the
  // first film & series row, then one every few rows (never two in a row);
  // the anime collections start right before the anime rows.
  let ordered = rows;
  if (!editMode && (filmCollections?.length || animeCollections?.length)) {
    const film = filmCollections ?? [];
    const isShown = (r: HomeRow) => !customization.hidden.includes(r.key) && metasOf(r).length > 0;
    const isFilm = (r: HomeRow) => !r.sourceRow && !animeKeys?.has(r.key) && !arabicKeys?.has(r.key) && isShown(r);
    const filmCount = rows.filter(isFilm).length;
    const gap = film.length ? Math.max(2, Math.floor((filmCount - 1) / film.length)) : 0;
    const out: HomeRow[] = [];
    let seen = 0;
    let c = 0;
    // Anime collections: the first right before the anime rows, the rest
    // spread between them (one after every two anime rows) so no two
    // collection rows sit back to back.
    const anime = animeCollections ?? [];
    let a = 0;
    let animeSeen = 0;
    for (const row of rows) {
      const isAnimeRow = !!animeKeys?.has(row.key) && isShown(row);
      if (isAnimeRow && a === 0 && anime.length) out.push(anime[a++]);
      out.push(row);
      if (isAnimeRow) {
        animeSeen++;
        if (a > 0 && a < anime.length && animeSeen % 2 === 0) out.push(anime[a++]);
      }
      if (isFilm(row)) {
        seen++;
        if (c < film.length && (seen === 1 || (seen - 1) % gap === 0)) out.push(film[c++]);
      }
    }
    while (a < anime.length) out.push(anime[a++]);
    ordered = out;
  }
  const all = ordered
    .filter((row) => editMode || !customization.hidden.includes(row.key))
    .map((row) => ({ row, metas: metasOf(row) }))
    .filter(({ row, metas }) => editMode || row.sourceRow || metas.length > 0);
  const lines = editMode
    ? all.map((row) => [{ row, columns: layout.count }])
    : rowLines(all, layout.count, ({ row, metas }) =>
        row.sourceRow || isRanked(row, metas.length) ? null : metas.length,
      );
  return (
    <div ref={box} className="flex flex-wrap gap-y-14" style={{ columnGap: layout.gap }}>
      {lines.flatMap((line, lineIndex) =>
        line.map(({ row: { row, metas }, columns }) => {
          const hidden = customization.hidden.includes(row.key);
          const idx = orderKeys.indexOf(row.key);
          const eager = lineIndex < 2;
          const alone = line.length === 1;
          const isRenamed = row.key in customization.renamed;
          const viewAll = row.fetcher ? (name: string) => openGrid({ title: name, fetcher: row.fetcher!, initial: row.metas }) : undefined;
          let rowEl;
          if (row.sourceRow) {
            rowEl = (
              <CustomSourcesRow
                sourceRow={row.sourceRow}
                editMode={editMode}
                onEditFolderImages={row.key.startsWith("nuvio-") ? undefined : onEditFolderImages}
              />
            );
          } else {
            const title = <RowTitle name={row.name} typed={isRenamed} onOpen={viewAll} />;
            const openAll = viewAll && (() => viewAll(rowNameNow(row.name, isRenamed)));
            rowEl = isRanked(row, metas.length) ? (
              <Row title={title} min={180} shape="rank" scrollKey={`home:${row.key}`} onViewAll={openAll}>
                {metas.slice(0, 10).map((m, i) => (
                  <TopRankCard key={m.id} meta={m} rank={i + 1} />
                ))}
              </Row>
            ) : (
              <Row
                title={title}
                scrollKey={`home:${row.key}`}
                layout={alone ? undefined : { ...layout, count: columns }}
                onEndReached={row.hasMore ? () => onLoadMore(row.key) : undefined}
                onViewAll={openAll}
              >
                {metas.map((m, i) => (
                  <PickCard key={`${m.id}-${i}`} meta={m} />
                ))}
              </Row>
            );
          }
          return (
            <div
              key={row.key}
              data-scroll-anchor={`row:${row.key}`}
              className="min-w-0"
              // a hair less than its columns, so that rounding never breaks the line
              style={{ width: alone ? "100%" : columns * (layout.cell + layout.gap) - layout.gap - 0.1 }}
            >
              {editMode && (
                <RowControls
                  name={row.name}
                  hidden={hidden}
                  canMoveUp={idx > 0}
                  canMoveDown={idx >= 0 && idx < orderKeys.length - 1}
                  onMoveUp={() => onMove(row.key, -1)}
                  onMoveDown={() => onMove(row.key, 1)}
                  onToggleHidden={() => onToggleHidden(row.key)}
                  onRename={(label) => onRename(row.key, label)}
                  onResetName={() => onRename(row.key, "")}
                  isRenamed={isRenamed}
                  numeralsActive={(customization.numerals ?? []).includes(row.key)}
                  canNumerals={row.metas.length >= 10}
                  onToggleNumerals={() => onToggleNumerals(row.key)}
                  heroActive={customization.heroSource === row.key}
                  canHero={row.metas.some((m) => m.background || m.poster)}
                  onToggleHero={() => onToggleHero?.(row.key)}
                  onDelete={row.sourceRow && !row.key.startsWith("nuvio-") ? () => onDeleteCustomSource?.(row.key) : undefined}
                />
              )}
              {!hidden && (eager ? rowEl : <LazyMount minHeight={340}>{rowEl}</LazyMount>)}
            </div>
          );
        }),
      )}
    </div>
  );
}
