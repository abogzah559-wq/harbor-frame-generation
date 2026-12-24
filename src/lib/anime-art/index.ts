/**
 * One poster and one backdrop per anime, the same wherever the title is shown:
 * card, banner, title page, server picker, "continue watching". They are the
 * largest its official sources have, are searched once and kept on this machine.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Meta } from "@/lib/cinemeta";
import { hasAnimeLinks } from "@/lib/providers/anime-links";
import { imageLangPriority } from "@/lib/providers/tmdb/tmdb-image-lang";
import { useSettings } from "@/lib/settings";
import { storedSettings } from "@/lib/settings/load";
import { getTitleBackdrop, useTitleBackdrop } from "@/lib/title-backdrop";
import { useElapsed } from "@/lib/use-elapsed";
import { CARD_PIXELS, isSharp, SLOTS, type Kind } from "./choose";
import { keepChoice, onChoice, readChoice, type Choice } from "./kept";
import { measured } from "./measure";
import { search } from "./search";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A picture that is large enough stays; it is only looked at again in case its
 *  address is gone. For a title without one, somebody may add one. */
const SHARP_MS = 90 * DAY_MS;
const WEAK_MS = 14 * DAY_MS;
/** A search that a failing network cut short is not repeated before this. */
const RETRY_MS = 60_000;
/** A banner or a page waits this long, then the poster stands in. */
const PAGE_WAIT_MS = 3000;

const running = new Map<string, Promise<void>>();
const failedAt = new Map<string, number>();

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
export function findArt(kind: Kind, id: string): Promise<void> {
  const { name: keys, tmdb, fanart } = access();
  const kept = readChoice(kind, id);
  const name = `${kind} ${id}`;
  const justFailed = Date.now() - (failedAt.get(name) ?? 0) < RETRY_MS;
  if ((kept && isFresh(kept, keys)) || justFailed) return Promise.resolve();
  const same = running.get(name);
  if (same) return same;
  const run = (async () => {
    if (kept?.url && kept.sharp && kept.keys === keys) {
      const still = await measured(kept.url).catch(() => null);
      if (!still || still.length > 0) return keepChoice(kind, [id], { ...kept, at: Date.now() });
    }
    const { ids, picture, complete } = await search(kind, id, { tmdb, fanart });
    const sharp = !!picture && isSharp(picture, SLOTS[kind]);
    if (!sharp && !complete) return void failedAt.set(name, Date.now());
    // A weak poster is still sharp on a card. A weak backdrop is never drawn.
    const drawn = sharp || kind === "poster" ? picture : null;
    const narrow = drawn && SLOTS[kind].across(drawn) < CARD_PIXELS ? drawn.width : undefined;
    keepChoice(kind, ids, { url: drawn?.url ?? null, card: drawn?.card, narrow, sharp, at: Date.now(), keys });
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

/** The poster `useCardPoster` gives, as far as it is known now. */
export function cardPoster(meta: Meta): string | undefined {
  const choice = hasAnimeLinks(meta.id) ? readChoice("poster", meta.id) : null;
  return choice?.card ?? choice?.url ?? meta.poster;
}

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

/** A card waits this long for the title's own picture before it draws the one
 *  that came with the list. */
const CARD_WAIT_MS = 1200;

/** The picture of a card for an anime: null while it is worth waiting for, which
 *  starts when the card is `near` the screen. Other titles keep the one they came
 *  with, and all do where the user has set up a service that makes the posters.
 *  `narrow`: its width in pixels, when it is too small to fill a card. */
export function useCardPoster(id: string, given: string | undefined, near = true): { src: string | null | undefined; narrow?: number } {
  const { rpdbKey, posterBaseUrl } = useSettings().settings;
  const anime = hasAnimeLinks(id) && !rpdbKey && !posterBaseUrl;
  const { choice, settled } = useArt("poster", anime && near ? id : null);
  const late = useElapsed(anime && near && !settled, CARD_WAIT_MS);
  if (!anime) return { src: given };
  return { src: choice?.card ?? choice?.url ?? (settled || late ? given : null), narrow: choice?.narrow };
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
