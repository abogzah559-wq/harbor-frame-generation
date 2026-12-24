import { isAnimeId } from "@/lib/anime-id";
import { useEffect, useMemo, useState } from "react";
import { addToWatchlist as traktAdd, removeFromWatchlist as traktRemove } from "@/lib/trakt/watchlist";
import { stremioIdToTraktTarget, traktTargetAs } from "@/lib/trakt/ids";
import { getSession as traktConnected } from "@/lib/trakt/session";
import type { TraktTarget } from "@/lib/trakt/types";
import { addToWatchlist as simklAdd, removeFromWatchlist as simklRemove } from "@/lib/simkl/watchlist";
import { simklTargetAs, stremioIdToSimklTarget } from "@/lib/simkl/ids";
import { isAuthenticated as simklConnected } from "@/lib/simkl/session";
import { setItemWithRecovery, freeStorageSpace } from "@/lib/storage-recovery";
import { CLOUD_OK, cloudWriteId, saveStremioBookmark, removeStremioBookmarks } from "@/lib/stremio";
import { storedSettings } from "@/lib/settings/load";
import { tmdbFromImdbCached, tmdbImdbCached, tmdbImdbId } from "@/lib/providers/tmdb";
import { readActiveStremioAuthKey } from "@/lib/auth";

const KEY = "harbor.watchlist.v1";
const AGG_KEY = "harbor.watchlist.aggregate.v1";
const subs = new Set<() => void>();

export type LocalEntry = {
  id: string;
  type: "movie" | "series";
  name: string;
  poster?: string;
  addedAt: number;
  /** The same title in other lists, where it goes by this id. */
  imdbId?: string;
};

export type WatchlistInput = {
  id: string;
  type?: string;
  name?: string;
  poster?: string;
  imdbId?: string | null;
  /** Any other ids of the title. */
  altIds?: Array<string | null | undefined>;
};

let memoryFallback: Map<string, LocalEntry> | null = null;

function inferType(id: string): "movie" | "series" {
  return id.includes(":tv:") || id.includes(":series:") ? "series" : "movie";
}

function normalizeType(type: string | undefined, id: string): "movie" | "series" {
  if (type === "series" || type === "tv" || type === "channel" || type === "anime") return "series";
  if (type === "movie") return "movie";
  return inferType(id);
}

function toEntry(input: WatchlistInput, imdbId?: string): LocalEntry {
  return {
    id: input.id,
    type: normalizeType(input.type, input.id),
    name: input.name ?? "",
    poster: input.poster,
    addedAt: Date.now(),
    ...(imdbId && imdbId !== input.id ? { imdbId } : {}),
  };
}

let parsed: { raw: string | null; map: Map<string, LocalEntry> } | null = null;

/** Every card asks, so the text is read into entries once per change. */
function entries(): ReadonlyMap<string, LocalEntry> {
  if (memoryFallback) return memoryFallback;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    /* no storage: an empty list */
  }
  if (parsed?.raw !== raw) parsed = { raw, map: parse(raw) };
  return parsed!.map;
}

function read(): Map<string, LocalEntry> {
  return new Map(entries());
}

function parse(raw: string | null): Map<string, LocalEntry> {
  const map = new Map<string, LocalEntry>();
  if (!raw) return map;
  try {
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return map;
    for (const el of arr) {
      if (typeof el === "string") {
        map.set(el, { id: el, type: inferType(el), name: "", addedAt: 0 });
      } else if (el && typeof el === "object" && typeof (el as { id?: unknown }).id === "string") {
        const e = el as { id: string; type?: string; name?: string; poster?: string; addedAt?: number; imdbId?: string };
        map.set(e.id, {
          id: e.id,
          type: e.type === "series" ? "series" : "movie",
          name: typeof e.name === "string" ? e.name : "",
          poster: typeof e.poster === "string" ? e.poster : undefined,
          addedAt: typeof e.addedAt === "number" ? e.addedAt : 0,
          ...(typeof e.imdbId === "string" ? { imdbId: e.imdbId } : {}),
        });
      }
    }
  } catch {
    return new Map();
  }
  return map;
}

function write(map: Map<string, LocalEntry>) {
  const payload = JSON.stringify(Array.from(map.values()));
  const ok = setItemWithRecovery(KEY, payload);
  if (!ok) {
    freeStorageSpace();
    const retry = setItemWithRecovery(KEY, payload);
    if (!retry) {
      memoryFallback = new Map(map);
      console.warn("[watchlist] localStorage exhausted, holding watchlist in memory only");
    } else {
      memoryFallback = null;
    }
  } else {
    memoryFallback = null;
  }
  notify();
}

function notify(): void {
  for (const s of subs) s();
}

export function readLocalEntries(): LocalEntry[] {
  return Array.from(entries().values());
}

export function subscribeWatchlist(fn: () => void): () => void {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

let aggregateIds: Set<string> = readAggregateCache();

function readAggregateCache(): Set<string> {
  try {
    const raw = localStorage.getItem(AGG_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return new Set(Array.isArray(arr) ? (arr as string[]).filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

function writeAggregateCache(set: Set<string>) {
  try {
    localStorage.setItem(AGG_KEY, JSON.stringify(Array.from(set)));
  } catch {
    /* swallow */
  }
}

/** What the linked services hold (`WatchlistSync`). Nobody is told when it is
 *  the same as before: a listener that ends up here again would never stop. */
export function setWatchlistAggregate(ids: Iterable<string>): void {
  const next = new Set(ids);
  if (next.size === aggregateIds.size && [...next].every((id) => aggregateIds.has(id))) return;
  aggregateIds = next;
  writeAggregateCache(aggregateIds);
  notify();
}

const SERVICES = ["stremio", "trakt", "simkl"] as const;
type Service = (typeof SERVICES)[number];
/** One list of ids per title; null until the service has answered. */
const linked: Record<Service, string[][] | null> = { stremio: null, trakt: null, simkl: null };
/** When a title was un-saved here, so that an older answer does not bring it back. */
const unsavedAt = new Map<string, number>();

function aggregate(): void {
  const known = SERVICES.flatMap((service) => linked[service]?.flat() ?? []);
  // Until every service has answered, the marks of the last start stay.
  setWatchlistAggregate(SERVICES.every((service) => linked[service]) ? known : [...aggregateIds, ...known]);
}

/** The ids of a title on the lists of Trakt and Simkl. */
export function listedIds({ type, ids }: { type: string; ids: { imdb?: string; tmdb?: number | string } }): string[] {
  const out: string[] = [];
  if (ids.imdb) out.push(ids.imdb);
  if (ids.tmdb) out.push(`tmdb:${type === "movie" ? "movie" : "tv"}:${ids.tmdb}`);
  return out;
}

/** What one service holds, as it was at the time `asked`. */
export function setLinkedWatchlist(service: Service, titles: string[][], asked = Date.now()): void {
  linked[service] = titles.filter((ids) => !unsavedSince(ids, asked));
  aggregate();
}

/** Un-saved here after `asked`: a list from that time still has it. */
export function unsavedSince(ids: string[], asked: number): boolean {
  return ids.some((id) => (unsavedAt.get(id) ?? -Infinity) >= asked);
}

/** The Stremio library let go of it altogether. A copy saved elsewhere stays. */
export function forgetStremioCopy(id: string): void {
  linked.stremio = linked.stremio?.filter((ids) => !ids.includes(id)) ?? null;
  if (SERVICES.some((service) => linked[service]?.some((ids) => ids.includes(id)))) return;
  setWatchlistAggregate([...aggregateIds].filter((other) => other !== id));
}

export function watchlistHas(...ids: Array<string | null | undefined>): boolean {
  const known = withKnownIds(ids);
  if (known.size === 0) return false;
  for (const id of known) if (aggregateIds.has(id)) return true;
  for (const entry of entries().values()) if (isEntryOf(entry, known)) return true;
  return false;
}

export function watchlistAllIds(): string[] {
  const out = new Set<string>(entries().keys());
  for (const id of aggregateIds) out.add(id);
  return Array.from(out);
}

type Title = { ids: Set<string>; type: "movie" | "series" };

const ANIME_ID = /^(kitsu|mal|anilist|anidb):/;
const IMDB_ID = /^tt\d+$/;

/** With the ids that are known to belong to the same title. */
export function withKnownIds(ids: Array<string | null | undefined>): Set<string> {
  const given = ids.filter((id): id is string => !!id);
  const more = given.flatMap((id) => [tmdbImdbCached(id), tmdbFromImdbCached(id)]);
  return new Set([...given, ...more.filter((id): id is string => !!id)]);
}

/** A season of an anime is saved by itself, though all its seasons share one imdb id. */
function isEntryOf(entry: LocalEntry, ids: Set<string>): boolean {
  if (ids.has(entry.id)) return true;
  const imdb = imdbOf(entry);
  if (!imdb || !ids.has(imdb)) return false;
  return !(isAnimeId(entry.id) && [...ids].some((id) => isAnimeId(id)));
}

/** Two seasons that a service lists under one imdb id: an anime site has a number
 *  for each, and these differ. */
function isOtherSeason(ids: string[], title: Title): boolean {
  if (ids.some((id) => isAnimeId(id) && title.ids.has(id))) return false;
  const sites = new Set([...title.ids].map((id) => id.match(ANIME_ID)?.[1]));
  return ids.some((id) => isAnimeId(id) && sites.has(id.match(ANIME_ID)![1]));
}

function imdbOf(entry: LocalEntry): string | null | undefined {
  return entry.imdbId ?? tmdbImdbCached(entry.id);
}

function titleOf(input: string | WatchlistInput): Title {
  if (typeof input === "string") return titleOf({ id: input });
  const { id, type, imdbId, altIds = [] } = input;
  return { ids: withKnownIds([id, imdbId, ...altIds]), type: normalizeType(type, id) };
}

/** Takes the titles off this device's list and off what the services are known to
 *  hold. A service knows more ids of a title than the card that was clicked: they
 *  join the title's own. Gives back what the services held. */
function forget(titles: Title[]): Record<Service, string[][]> {
  const byId = new Map<string, Title>();
  for (const title of titles) for (const id of title.ids) byId.set(id, title);
  const learn = (title: Title, id: string) => {
    title.ids.add(id);
    byId.set(id, title);
  };
  const local = read();
  const held: Record<Service, string[][]> = { stremio: [], trakt: [], simkl: [] };
  for (let known = -1; known !== byId.size; ) {
    known = byId.size;
    const before = new Map(titles.map((title) => [title, new Set(title.ids)]));
    for (const service of SERVICES) {
      linked[service] =
        linked[service]?.filter((ids) => {
          const title = ids.map((id) => byId.get(id)).find((t) => t && !isOtherSeason(ids, t));
          if (!title) return true;
          held[service].push(ids);
          // The number of a season is learned only for a title that has none: it
          // may be another season's that shares the imdb id.
          const isSeason = [...title.ids].some((id) => isAnimeId(id));
          for (const id of ids) if (!isSeason || !isAnimeId(id)) learn(title, id);
          return false;
        }) ?? null;
    }
    for (const entry of [...local.values()]) {
      const title = byId.get(entry.id) ?? byId.get(imdbOf(entry) ?? "");
      if (!title || !isEntryOf(entry, before.get(title)!)) continue;
      local.delete(entry.id);
      learn(title, entry.id);
      if (entry.imdbId) learn(title, entry.imdbId);
    }
  }
  const now = Date.now();
  for (const id of byId.keys()) {
    unsavedAt.set(id, now);
    aggregateIds.delete(id);
  }
  writeAggregateCache(aggregateIds);
  write(local);
  return held;
}

let last: Promise<unknown> = Promise.resolve();

/** The services are written to in the order of the clicks: a quick second click
 *  must not overtake the first. One that hangs holds the next up for a while only. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = last.then(job);
  last = Promise.race([mine, new Promise((r) => setTimeout(r, 20_000))]).catch(() => {});
  return mine;
}

/** The mark goes at once, here and in the linked services, under every id of the
 *  title. False when a service did not take it: there the title is still saved,
 *  so its mark comes back and it can be tried again. */
export function removeFromWatchlist(
  input: string | WatchlistInput | WatchlistInput[],
): Promise<boolean> {
  const titles = (Array.isArray(input) ? input : [input]).map(titleOf);
  const marked = new Set(aggregateIds);
  const authKey = readActiveStremioAuthKey();
  const held = forget(titles);
  return inTurn(() => removeFromServices(titles, held, marked, authKey));
}

async function removeFromServices(
  titles: Title[],
  held: Record<Service, string[][]>,
  marked: Set<string>,
  authKey: string | null,
): Promise<boolean> {
  const inStremio = new Set(held.stremio.flat());
  const unsure = titles.filter((t) => ![...t.ids].some((id) => IMDB_ID.test(id) || inStremio.has(id)));
  if (unsure.length > 0 && (authKey || traktConnected() || simklConnected())) {
    // Saved from a page that knew its imdb id, removed from a card that does not.
    const key = storedSettings().tmdbKey;
    const found = await Promise.all(unsure.map((title) => findImdbId(title, key)));
    if (found.some(Boolean)) for (const service of SERVICES) held[service].push(...forget(titles)[service]);
  }

  const all = [...new Set(titles.flatMap((t) => [...t.ids]))];
  const left: Record<Service, string[]> = { stremio: [], trakt: [], simkl: [] };
  /** `left` names only what the library really has. */
  let seen = false;
  await Promise.all([
    authKey && removeStremioBookmarks(authKey, all.filter((id) => CLOUD_OK.test(id))).then((r) => void ((left.stremio = r.left), (seen = r.seen))),
    traktConnected() && traktRemove(titles.flatMap(traktTargets)).then((ok) => void (left.trakt = ok ? [] : all)),
    simklConnected() && simklRemove(titles.map((t) => [...t.ids])).then((ok) => void (left.simkl = ok ? [] : all)),
  ]);

  let done = true;
  for (const service of SERVICES) {
    const still = new Set(left[service]);
    if (still.size === 0) continue;
    // What it holds is not known before it has answered: the marks there were count.
    const there = linked[service] ? held[service] : all.filter((id) => marked.has(id)).map((id) => [id]);
    const back = there.filter((ids) => ids.some((id) => still.has(id)));
    if (linked[service] && back.length === 0 && !(service === "stremio" && seen)) continue;
    done = false;
    for (const id of linked[service] ? [...back.flat(), ...(service === "stremio" ? still : [])] : all) unsavedAt.delete(id);
    if (linked[service]) linked[service] = [...linked[service], ...back];
    setWatchlistAggregate([...aggregateIds, ...back.flat()]);
  }
  return done;
}

async function findImdbId(title: Title, tmdbKey: string): Promise<boolean> {
  const tmdb = [...title.ids].find((id) => id.startsWith("tmdb:"));
  const imdb = tmdb && (await tmdbImdbId(tmdbKey, tmdb).catch(() => null));
  if (imdb) title.ids.add(imdb);
  return !!imdb;
}

const unsaveFailed = new Set<() => void>();

/** Told when a service did not let go of a title: its mark is back then. */
export function onUnsaveFailed(fn: () => void): () => void {
  unsaveFailed.add(fn);
  return () => void unsaveFailed.delete(fn);
}

/** Takes a title off the watchlist. A failure is told by itself. */
export async function unsave(input: WatchlistInput): Promise<void> {
  if (!(await removeFromWatchlist(input))) for (const fn of unsaveFailed) fn();
}

export function toggleWatchlist(input: WatchlistInput): boolean {
  const title = titleOf(input);
  if (watchlistHas(...title.ids)) {
    void unsave(input);
    return false;
  }
  const map = read();
  map.set(input.id, toEntry(input, [...title.ids].find((id) => IMDB_ID.test(id))));
  for (const id of title.ids) unsavedAt.delete(id);
  write(map);
  const authKey = readActiveStremioAuthKey();
  void inTurn(() =>
    Promise.all([saveToTrakt(input.id, title), saveToSimkl(input.id, title), saveToStremio(authKey, input, title)]),
  );
  return true;
}

/** The service has it now, unless it was un-saved again in the meantime. */
function keepLinked(service: Service, id: string, ids: string[]): void {
  if (!entries().has(id)) return;
  if (linked[service]) linked[service] = [...linked[service], ids];
  setWatchlistAggregate([...aggregateIds, ...ids]);
}

/** The ids it has on the lists of Trakt and Simkl: see `listedIds`. */
const idsThere = ({ ids }: Title) => [...ids].filter((id) => !isAnimeId(id));

async function saveToTrakt(id: string, title: Title): Promise<void> {
  const r = stremioIdToTraktTarget(id);
  if (!r.ok || !traktConnected()) return;
  if (await traktAdd(traktTargetAs(r.target, title.type))) keepLinked("trakt", id, idsThere(title));
}

async function saveToSimkl(id: string, title: Title): Promise<void> {
  const r = stremioIdToSimklTarget(id);
  if (!r.ok || !simklConnected()) return;
  if (await simklAdd(simklTargetAs(r.target, title.type))) keepLinked("simkl", id, idsThere(title));
}

async function saveToStremio(
  authKey: string | null,
  { id, imdbId, name, poster }: WatchlistInput,
  title: Title,
): Promise<void> {
  const writeId = authKey && cloudWriteId(id, imdbId ?? null, !!imdbId);
  if (!writeId) return;
  try {
    await saveStremioBookmark(authKey, writeId, { type: title.type, name, poster });
    keepLinked("stremio", id, [writeId]);
  } catch (e) {
    console.warn("[watchlist] stremio sync failed", e);
  }
}

/** Trakt takes a title under any of its ids, and passes over the ones it does not know. */
function traktTargets({ ids, type }: Title): TraktTarget[] {
  return [...ids].flatMap((id) => {
    const r = stremioIdToTraktTarget(id);
    return r.ok ? [traktTargetAs(r.target, type)] : [];
  });
}

export function useInWatchlist(
  id: string | undefined,
  altIds?: Array<string | null | undefined>,
): boolean {
  const candidates = useMemo(() => {
    const arr: string[] = [];
    if (id) arr.push(id);
    if (altIds) for (const a of altIds) if (a) arr.push(a);
    return arr;
  }, [id, altIds?.join("|")]);

  const check = () => watchlistHas(...candidates);

  const [has, setHas] = useState<boolean>(check);
  useEffect(() => {
    setHas(check());
    const tick = () => setHas(check());
    subs.add(tick);
    return () => {
      subs.delete(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidates.join("|")]);
  return has;
}
