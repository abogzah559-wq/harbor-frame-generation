import { useEffect, useRef, useState } from "react";
import { isSharp, SLOTS, type Size } from "@/lib/anime-art/choose";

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

const chosen = new Map<string, HeroArt>();

const toOriginal = (url: string) => url.replace(/\/t\/p\/w\d+\//, "/t/p/original/");

function probe(url: string): Promise<Size | null> {
  return new Promise((resolve) => {
    const img = new Image();
    let done = false;
    const finish = (size: Size | null) => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve(size);
    };
    const timer = window.setTimeout(() => finish(null), PROBE_MS);
    img.decoding = "async";
    img.onload = () => finish({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => finish(null);
    img.src = url;
  });
}

/** First candidate (in priority order) that is at least MIN_WIDTH wide;
 *  otherwise the widest one that loaded, or none when it has to be `sharp`.
 *  Tried one at a time, so usually only the image that ends up on screen is
 *  downloaded. */
async function pickBackdrop(candidates: string[], sharp: boolean): Promise<string | undefined> {
  const list = [...new Set(candidates.filter(Boolean).map(toOriginal))].slice(0, 4);
  let best: { url: string; width: number } | null = null;
  for (const url of list) {
    const size = await probe(url);
    if (!size) continue;
    if (sharp ? isSharp(size, SLOTS.backdrop) : size.width >= MIN_WIDTH) return url;
    if (!best || size.width > best.width) best = { url, width: size.width };
  }
  return sharp ? undefined : best?.url;
}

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
  const [art, setArt] = useState<HeroArt | null>(() => chosen.get(id) ?? null);
  const [timedOut, setTimedOut] = useState(false);
  const currentId = useRef(id);
  currentId.current = id;
  const inFlight = useRef<Set<string>>(new Set());
  const latest = useRef({ candidates, title, sharp });
  latest.current = { candidates, title, sharp };

  useEffect(() => {
    setArt(chosen.get(id) ?? null);
    setTimedOut(false);
    const timer = window.setTimeout(() => setTimedOut(true), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [id]);

  const hasCandidate = candidates.some(Boolean);
  useEffect(() => {
    const done = chosen.get(id);
    if (done) {
      setArt((prev) => (prev === done ? prev : done));
      return;
    }
    if (inFlight.current.has(id)) return;
    if (!ready && !(timedOut && hasCandidate)) return;
    inFlight.current.add(id);
    const snap = latest.current;
    void pickBackdrop(snap.candidates.filter((c): c is string => !!c), snap.sharp).then((backdrop) => {
      inFlight.current.delete(id);
      const now = currentId.current === id ? latest.current : snap;
      const next: HeroArt = { backdrop, title: snap.title || now.title };
      chosen.set(id, next);
      if (currentId.current === id) setArt(next);
    });
  }, [id, ready, timedOut, hasCandidate]);

  if (pinned) return { ...(art ?? { title }), backdrop: toOriginal(pinned) };
  return art;
}
