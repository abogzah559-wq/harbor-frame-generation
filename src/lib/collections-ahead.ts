/**
 * The collections, made ready while nobody needs the machine: the first list of each and
 * its first posters, and the covers of the tiles that a row shows. Opened for the first
 * time, a collection then has its titles at once.
 *
 * One thing after another, and only in a quiet moment: nothing plays, no page moves, and
 * no picture is waited for on the screen. What is on this machine already is left alone,
 * so that all of it is asked for once and not at every start.
 */
import { useEffect } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useAuth } from "@/lib/auth";
import { isRushing } from "@/lib/calm";
import { ownRows, type SourceFolder, type SourceRow } from "@/lib/custom-sources";
import { firstPage } from "@/lib/feed/pages";
import { isPlaying, onDisk, picturesFilled, savePicture, storeReady } from "@/lib/image-cache";
import { afterPictures } from "@/lib/image-cache/download";
import { LATER } from "@/lib/image-cache/line";
import { slowLine } from "@/lib/image-cache/line-speed";
import { tileSized } from "@/lib/image-cache/tmdb-size";
import { briefly, keepPage, keptPage, roomAhead } from "@/lib/kept-pages";
import { buildFolderGrid } from "@/lib/nuvio/folder-grid";
import { loadNuvioPresets, NUVIO_ANIME_PREFIX } from "@/lib/nuvio/presets";
import { useSettings } from "@/lib/settings";
import { whenIdle } from "@/lib/when-idle";

type Keys = Parameters<typeof buildFolderGrid>[1];

/** The front page has its own lists and pictures to get first. */
const START_MS = 15_000;
const PAUSE_MS = 700;
/** As many tiles as a row shows, and as many titles as a list. */
const SHOWN = 8;
/** At one start. The covers weigh 1 to 4 MB each. */
const MOST_COVERS = 20;
/** A mouse that only passes over a tile is not on it (the same for titles in title-ahead.ts). */
const REST_MS = 110;
/** The part of the disk's room that pictures may take before anybody has looked at them:
 *  more would push out those that are looked at every day. */
const ROOM = 0.5;
/** Two rows of posters: enough to have the page whole until the list itself comes. */
const TITLES = 14;

const metered = (): Promise<boolean> => (isTauri() ? invoke<boolean>("line_is_metered").catch(() => false) : Promise.resolve(false));
const pause = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));

const quietMoment = (): Promise<void> =>
  new Promise((go) => {
    const look = () => {
      if (isPlaying() || isRushing() || document.hidden) setTimeout(look, 2000);
      else afterPictures(() => whenIdle(go, 5000));
    };
    look();
  });

/** Asks for the first list of a collection that has none here, and keeps it. Null when
 *  there is nothing to do. */
async function firstList(folder: SourceFolder, keys: Keys) {
  const grid = await buildFolderGrid(folder, keys).catch(() => null);
  if (!grid || "error" in grid || !grid.id || keptPage(grid.id) || !roomAhead()) return null;
  const metas = await firstPage(grid.id, grid.fetcher).catch(() => []);
  if (metas.length > 0) keepPage(grid.id, briefly(metas, TITLES), true);
  return metas;
}


const pointedAt = new Set<string>();
let resting: ReturnType<typeof setTimeout> | undefined;

/** Somebody has the mouse on a collection: it is likely to be opened next. */
export function pointAtCollection(folder: SourceFolder, keys: Keys): void {
  leaveCollection();
  if (pointedAt.has(folder.id) || isPlaying()) return;
  resting = setTimeout(() => {
    pointedAt.add(folder.id);
    void firstList(folder, keys);
  }, REST_MS);
}

export const leaveCollection = (): void => clearTimeout(resting);

export async function prepareAll(rows: SourceRow[], keys: Keys, gone: () => boolean): Promise<void> {
  await Promise.all([storeReady, pause(START_MS)]);
  let covers = 0;
  for (const folder of rows.flatMap((row) => row.folders.slice(0, SHOWN))) {
    await quietMoment();
    // Nobody has asked for any of it: it is not worth what a phone's line costs.
    if (gone() || (await metered())) return;
    const metas = await firstList(folder, keys);
    // On a slow line pictures that may never be looked at are not worth what they take.
    if (!slowLine() && picturesFilled() < ROOM) {
      for (const { poster } of metas?.slice(0, SHOWN) ?? []) if (poster && !gone()) await savePicture(poster, { rank: () => LATER });
      const cover = folder.coverImageUrl && tileSized(folder.coverImageUrl);
      if (cover && covers < MOST_COVERS && !onDisk(cover)) {
        covers++;
        await quietMoment();
        if (!gone()) await savePicture(cover, { rank: () => LATER });
      }
    }
    if (metas) await pause(PAUSE_MS);
  }
}

/** Starts with the app and goes on where it was the last time. */
export function useCollectionsAhead(): void {
  const { settings } = useSettings();
  const { authKey } = useAuth();
  const { tmdbKey, mdblistKey } = settings;
  const noAnime = settings.hideContent.anime;
  const own = settings.homeRows.customSources;
  useEffect(() => {
    let gone = false;
    void loadNuvioPresets().then((presets) => {
      const rows = [...presets, ...ownRows(own ?? [], presets)].filter((row) => !(noAnime && row.id.startsWith(NUVIO_ANIME_PREFIX)));
      return prepareAll(rows, { tmdbKey, mdblistKey, authKey }, () => gone);
    });
    return () => {
      gone = true;
    };
  }, [tmdbKey, mdblistKey, authKey, noAnime, own]);
}
