/**
 * One poster and one backdrop per anime, the same wherever the title is shown:
 * card, banner, title page, server picker, "continue watching". They are the
 * largest its official sources have, are searched once and kept on this machine.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Meta } from "@/lib/cinemeta";
import { gathered } from "@/lib/gather";
import { afterPictures } from "@/lib/image-cache/download";
import { fills } from "@/lib/image-cache/tmdb-size";
import { hasAnimeLinks } from "@/lib/providers/anime-links";
import { imageLangPriority } from "@/lib/providers/tmdb/tmdb-image-lang";
import { useSettings } from "@/lib/settings";
import { storedSettings } from "@/lib/settings/load";
import { getTitleBackdrop, useTitleBackdrop } from "@/lib/title-backdrop";
import { useElapsed } from "@/lib/use-elapsed";
import { CARD_PIXELS, isSharp, SLOTS, type Kind } from "./choose";
import { keepChoice, onChoice, readChoice, type Choice } from "./kept";
import { COPY_PIXELS, measured } from "./measure";
import { search } from "./search";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A picture that is large enough stays; it is only looked at again in case its
 *  address is gone. For a title without one, somebody may add one. */
const SHARP_MS = 90 * DAY_MS;
const WEAK_MS = 14 * DAY_MS;
/** A search that a failing network cut short is repeated after this long, each
 *  time later than the time before. */
const RETRY_MS = [3000, 10_000, 30_000, 120_000, 600_000];
/** A banner or a page waits this long, then the poster stands in. */
const PAGE_WAIT_MS = 3000;

const running = new Map<string, Promise<void>>();
const failed = new Map<string, { times: number; until: number }>();

/** Which sources the user's settings open. Holds no key. */
function access(): { tmdb: string; fanart: string; name: string } {
  const { tmdbKey, fanartKey } = storedSettings();
  const name = [tmdbKey && `tmdb ${imageLangPriority().join()}`, fanartKey && "fanart"].filter(Boolean).join(" ");
  return { tmdb: tmdbKey, fanart: fanartKey, name };
}

function isFresh(kept: Choice, keys: string): boolean {
  return kept.keys === keys && Date.now() - kept.at < (kept.sharp ? SHARP_MS : WEAK_MS);
}

/** Searches the picture, unless it is known. Settles when there is nothing more
 *  to wait for; never rejects. */
export function findArt(kind: Kind, id: string, pixels?: number): Promise<void> {
  const { name: keys, tmdb, fanart } = access();
  const kept = readChoice(kind, id);
  const name = `${kind} ${id}`;
  // A larger screen asks again.
  if ((kept && isFresh(kept, keys) && !((pixels ?? 0) > (kept.need ?? Infinity))) || Date.now() < (failed.get(name)?.until ?? 0)) return Promise.resolve();
  const same = running.get(name);
  if (same) return same;
  const run = (async () => {
    if (kept?.url && kept.sharp && kept.keys === keys && kind !== "card") {
      const still = await measured(kept.url).catch(() => null);
      if (!still || still.length > 0) return keepChoice(kind, [id], { ...kept, at: Date.now() });
    }
    const { ids, picture, complete } = await search(kind, id, { tmdb, fanart }, pixels);
    const slot = pixels ? { ...SLOTS[kind], least: pixels } : SLOTS[kind];
    const sharp = !!picture && isSharp(picture, slot);
    if (!sharp && !complete) {
      const times = failed.get(name)?.times ?? 0;
      return void failed.set(name, { times: times + 1, until: Date.now() + RETRY_MS[Math.min(times, RETRY_MS.length - 1)] });
    }
    failed.delete(name);
    // A weak poster is still sharp on a card. A weak backdrop is never drawn.
    const drawn = sharp || kind !== "backdrop" ? picture : null;
    const narrow = drawn && (kind === "card" || slot.across(drawn) < CARD_PIXELS) ? slot.across(drawn) : undefined;
    keepChoice(kind, ids, { url: drawn?.url ?? null, card: drawn?.card, narrow, need: pixels, sharp, at: Date.now(), keys });
  })().finally(() => running.delete(name));
  running.set(name, run);
  return run;
}

/** Whether a title can stand in a banner. An anime can before its picture is known,
 *  and cannot once it is known that there is none. */
export function hasBackdrop(meta: Meta): boolean {
  if (!hasAnimeLinks(meta.id)) return !!meta.background;
  const kept = readChoice("backdrop", meta.id);
  return !kept || !!kept.url || !!getTitleBackdrop(meta.id);
}

/**
 * The first `most` of `metas` that can stand in a banner. The picture of an anime
 * is searched before the anime comes in, and one that has none is passed over.
 * Where no title has a picture they all come in, with their posters.
 */
export function useBannerTitles(metas: Meta[], most: number): Meta[] {
  const ruledOut = (m: Meta) => backdropKnown(m) && !hasBackdrop(m);
  const known = useSyncExternalStore(onChoice, () => metas.map((m) => (backdropKnown(m) ? Number(hasBackdrop(m)) : "?")).join(""));
  // Ends also when the network cut the search short.
  const [ended, setEnded] = useState("");
  const wanted = metas.filter((m) => !ruledOut(m)).slice(0, most).filter((m) => !backdropKnown(m)).map((m) => m.id);
  const asking = wanted.join(" ");
  useEffect(() => {
    if (!asking) return;
    let alive = true;
    void Promise.all(asking.split(" ").map((id) => findArt("backdrop", id))).then(() => alive && setEnded(asking));
    return () => {
      alive = false;
    };
  }, [asking]);
  const late = useElapsed(metas.length > 0, PAGE_WAIT_MS);
  // A banner that has shown something is not emptied again.
  const begun = useRef(false);
  const waits = !begun.current && !!asking && ended !== asking && !late;
  const titles = useMemo(() => {
    const pictured = metas.filter((m) => backdropKnown(m) && hasBackdrop(m));
    if (pictured.length > 0) return pictured.slice(0, most);
    if (waits) return [];
    const open = metas.filter((m) => !ruledOut(m));
    return (open.length > 0 ? open : metas).slice(0, most);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metas, known, waits, most]);
  useEffect(() => {
    if (titles.length > 0) begun.current = true;
  }, [titles]);
  return titles;
}

/** The backdrop `useTitleArt` gives, for work that no component waits for. */
export async function titleBackdrop(meta: Meta): Promise<string | undefined> {
  const pinned = getTitleBackdrop(meta.id);
  if (pinned || !hasAnimeLinks(meta.id)) return pinned ?? meta.background;
  await findArt("backdrop", meta.id);
  return readChoice("backdrop", meta.id)?.url ?? undefined;
}

/** Whether a title without a backdrop has none: a search that the network cut
 *  short says nothing. */
export const backdropKnown = (meta: Meta): boolean => !hasAnimeLinks(meta.id) || !!readChoice("backdrop", meta.id);

/** What this machine has for a card of `pixels` across: the smallest copy that fills
 *  it, or else the widest one, unless that is no wider than what the card has. */
export function ownPoster(id: string, pixels: number, has = 0): string | undefined {
  const copies = (["card", "poster"] as const).flatMap((kind) => {
    const c = readChoice(kind, id);
    if (!c?.url) return [];
    const whole = { url: c.url, width: c.narrow ?? (c.sharp ? SLOTS.poster.least : CARD_PIXELS) };
    return c.card ? [{ url: c.card, width: Math.min(whole.width, COPY_PIXELS) }, whole] : [whole];
  });
  const fit = copies.filter((c) => fills(c.width, pixels)).sort((a, b) => a.width - b.width)[0];
  const best = fit ?? copies.sort((a, b) => b.width - a.width)[0];
  return best && best.width > has * 1.05 ? best.url : undefined;
}

/** The poster `useCardPoster` gives, as far as it is known now. */
export function cardPoster(meta: Meta): string | undefined {
  return (hasAnimeLinks(meta.id) && ownPoster(meta.id, 0)) || meta.poster;
}

/** The cards that turn out to be too small within this time ask together, once the
 *  pictures on the screen are there. */
const ROW_MS = 700;
const withTheRow = gathered<string, void>(() => new Promise((go) => void afterPictures(() => go(new Map()))), 200, ROW_MS);

/** The title's picture, and whether there is still something to wait for. */
function useArt(kind: Kind, id: string | null): { choice: Choice | null; settled: boolean } {
  const choice = useSyncExternalStore(onChoice, () => (id ? readChoice(kind, id) : null));
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    void findArt(kind, id).then(() => alive && setAsked(id));
    return () => {
      alive = false;
    };
  }, [kind, id]);
  return { choice, settled: !!choice || asked === id };
}

/** The picture of a card, there at once: the title's own where this machine knows
 *  it already, or else the one that came with the list. No card asks for anything
 *  but its picture. `tooSmall` tells how wide that turned out to be when it does
 *  not fill the card: only then is a better one searched, for the whole row at once.
 *  `steady`: what the card has already is not replaced. Titles that are not an anime keep the one they came with, and all
 *  do where the user has set up a service that makes the posters. */
export function useCardPoster(id: string, given: string | undefined): { src: string | undefined; anime: boolean; steady: boolean; tooSmall: (width: number, pixels: number) => void } {
  const { rpdbKey, posterBaseUrl } = useSettings().settings;
  const anime = hasAnimeLinks(id) && !rpdbKey && !posterBaseUrl;
  const [small, setSmall] = useState<{ id: string; width: number; pixels: number } | null>(null);
  const { width, pixels } = small?.id === id ? small : { width: 0, pixels: 0 };
  // What a card has begun with it keeps: a picture that is found later is for the
  // next time, unless this one is too small.
  const begun = useRef<{ id: string; url?: string }>(undefined);
  if (begun.current?.id !== id) begun.current = { id, url: anime ? ownPoster(id, CARD_PIXELS) : undefined };
  const better = useSyncExternalStore(onChoice, () => (anime && width ? ownPoster(id, pixels, width) : undefined));
  useEffect(() => {
    if (!width) return;
    let alive = true;
    void withTheRow(id).then(() => (alive ? findArt("card", id, pixels) : undefined));
    return () => {
      alive = false;
    };
  }, [id, width, pixels]);
  const tooSmall = useCallback((w: number, p: number) => setSmall((s) => (s?.id === id ? s : { id, width: w, pixels: p })), [id]);
  return { src: better ?? begun.current.url ?? given, anime, steady: anime && !better, tooSmall };
}

export type TitleArt = {
  poster?: string;
  /** the poster about 500 pixels wide, where there is such a copy */
  card?: string;
  /** Undefined once `settled`: there is none that would be sharp, `PosterBackdrop`
   *  is drawn in its place. A small one is never drawn large. */
  backdrop?: string;
  settled: boolean;
};

/** The one poster and the one backdrop of a title. A backdrop that the user has
 *  pinned comes first; a title that is not an anime has the ones it came with. */
export function useTitleArt(meta: Pick<Meta, "id" | "poster" | "background">): TitleArt {
  const pinned = useTitleBackdrop(meta.id);
  const id = hasAnimeLinks(meta.id) ? meta.id : null;
  const poster = useArt("poster", id);
  const backdrop = useArt("backdrop", id);
  const late = useElapsed(!!id && !backdrop.settled, PAGE_WAIT_MS);
  if (!id) return { poster: meta.poster, card: meta.poster, backdrop: pinned ?? meta.background, settled: true };
  return {
    poster: poster.choice?.url ?? meta.poster,
    card: poster.choice?.card ?? poster.choice?.url ?? meta.poster,
    backdrop: pinned ?? backdrop.choice?.url ?? undefined,
    settled: !!pinned || backdrop.settled || late,
  };
}
