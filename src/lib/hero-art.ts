import { useEffect, useRef, useState } from "react";
import { isSharp, SLOTS } from "@/lib/anime-art/choose";
import { measured } from "@/lib/anime-art/measure";

/** The backdrop and title a title page shows. They are chosen once,
 *  when the page's details have loaded, and never swapped afterwards: the
 *  sources answer at different times, and showing each answer as it came in
 *  made the picture and the title change several times on screen. */
export type HeroArt = { backdrop?: string; title: string };

/** Wide enough to stay sharp on a full-width 1080p hero. */
const MIN_WIDTH = 1920;
/** Longest wait for the details before choosing from what is there. */
const SETTLE_MS = 1500;
/** Longest wait for one candidate image to report its size. */
const PROBE_MS = 4000;

/** Kept on this machine: the next time the page opens with its picture. */
const KEY = "harbor.hero-art.v1";
const MOST = 600;
let loaded: Map<string, HeroArt> | null = null;
/** Chosen before everything had answered: good until Harbor closes. */
const early = new Set<string>();

function chosen(): Map<string, HeroArt> {
  if (loaded) return loaded;
  try {
    loaded = new Map(JSON.parse(localStorage.getItem(KEY) ?? "[]") as Array<[string, HeroArt]>);
  } catch {
    loaded = new Map();
  }
  return loaded;
}

function keep(id: string, art: HeroArt | null, whole = true): void {
  const all = chosen();
  all.delete(id);
  if (whole) early.delete(id);
  else early.add(id);
  if (art) all.set(id, art);
  for (const oldest of all.keys()) {
    if (all.size <= MOST) break;
    all.delete(oldest);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify([...all].filter(([known]) => !early.has(known))));
  } catch {
    /* chosen again next time */
  }
}

/** The picture that was chosen cannot be had any more: another one next time. */
export const forgetHeroArt = (id: string): void => void (chosen().has(id) && keep(id, null));

const toOriginal = (url: string) => url.replace(/\/t\/p\/w\d+\//, "/t/p/original/");

/** First candidate (in priority order) that is at least MIN_WIDTH wide;
 *  otherwise the widest one that there is, or none when it has to be `sharp`.
 *  Only the first bytes of each are read, all at once: the one that ends up on
 *  screen is downloaded at the size of the screen. */
async function pickBackdrop(candidates: string[], sharp: boolean): Promise<string | undefined> {
  const list = [...new Set(candidates.filter(Boolean).map(toOriginal))].slice(0, 4);
  // Nothing to choose from, so nothing to measure.
  if (list.length <= 1 && !sharp) return list[0];
  const silent = new Promise<[]>((none) => setTimeout(none, PROBE_MS, []));
  const sizes = list.map((url) => Promise.race([measured(url).catch(() => []), silent]));
  let best: { url: string; width: number } | null = null;
  for (const size of sizes) {
    const [found] = await size;
    if (!found) continue;
    if (sharp ? isSharp(found, SLOTS.backdrop) : found.width >= MIN_WIDTH) return found.url;
    if (!best || found.width > best.width) best = found;
  }
  return sharp ? undefined : best?.url;
}

const choosing = new Map<string, Promise<HeroArt>>();

/** Chooses the art of a title, once. `whole`: every source has answered. */
function choose(id: string, candidates: (string | undefined | null)[], title: string, sharp: boolean, whole: boolean): Promise<HeroArt> {
  const known = chosen().get(id);
  if (known) return Promise.resolve(known);
  const same = choosing.get(id);
  if (same) return same;
  const work = pickBackdrop(candidates.filter((c): c is string => !!c), sharp)
    .then((backdrop) => {
      const art = { backdrop, title };
      // Without a picture it may only have been a bad moment.
      if (backdrop) keep(id, art, whole);
      return art;
    })
    .finally(() => choosing.delete(id));
  choosing.set(id, work);
  return work;
}

/** The picture a title's page will open with, for who gets it ready. */
export const chooseHeroArt = (id: string, candidates: (string | undefined)[], title: string, whole: boolean): Promise<string | undefined> =>
  choose(id, candidates, title, false, whole).then((art) => art.backdrop);

export function useSettledHeroArt({
  id,
  ready,
  candidates,
  title,
  sharp = false,
  pinned,
}: {
  id: string;
  /** The page's details have loaded (or there is nothing more to wait for). */
  ready: boolean;
  /** Backdrop candidates, best first. */
  candidates: (string | undefined | null)[];
  title: string;
  /** Rather none than one that would be enlarged. */
  sharp?: boolean;
  /** A backdrop the user pinned always wins and may change at any time. */
  pinned?: string;
}): HeroArt | null {
  const [art, setArt] = useState<HeroArt | null>(() => chosen().get(id) ?? null);
  const [timedOut, setTimedOut] = useState(false);
  const currentId = useRef(id);
  currentId.current = id;
  const latest = useRef({ candidates, title, sharp });
  latest.current = { candidates, title, sharp };

  useEffect(() => {
    setArt(chosen().get(id) ?? null);
    setTimedOut(false);
    const timer = window.setTimeout(() => setTimedOut(true), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [id]);

  const hasCandidate = candidates.some(Boolean);
  useEffect(() => {
    const done = chosen().get(id);
    if (done) {
      setArt((prev) => (prev === done ? prev : done));
      return;
    }
    if (!ready && !(timedOut && hasCandidate)) return;
    const { candidates, title, sharp } = latest.current;
    void choose(id, candidates, title, sharp, ready).then((art) => currentId.current === id && setArt(art));
  }, [id, ready, timedOut, hasCandidate]);

  if (pinned) return { ...(art ?? { title }), backdrop: toOriginal(pinned) };
  return art;
}
