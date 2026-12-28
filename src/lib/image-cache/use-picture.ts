import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { openInOrder } from "./in-order";
import { isRushing, whenCalm } from "@/lib/calm";
import { isNear, watchSight } from "@/lib/visibility";
import { lookAtLine } from "./download";
import { LATER, NEVER, NEXT, NOW, SHARP, SOON, SOON_AFTER, WIDE } from "./line";
import { slowLine } from "./line-speed";
import { earlyCopy, isWide } from "./tmdb-size";
import { discardPicture, isPlaying, onDisk, openPicture, peekPicture, peekWidth, storeReady, type Picture } from "./index";

export type Shown = { url: string; src: string; width?: number; /** no need to fade it in */ instant: boolean; /** a small copy, until the picture itself is here */ early?: boolean };

type Options = {
  /** what the picture belongs to: another owner starts from nothing, a new
   *  address for the same owner replaces the old picture once it is ready */
  owner: string;
  /** the element it is drawn in: failed pictures are only retried near the screen */
  el?: RefObject<Element | null>;
  /** before the cards of the page. Where the line is slow only a first look is, and the
   *  whole picture comes after theirs, or with a small copy of it up, last */
  urgent?: "first" | "whole" | "over";
  /** do not load yet */
  hold?: boolean;
  /** a picture that is already here is not replaced by a better one that has to
   *  be downloaded first */
  steady?: boolean;
  /** on a slow line a small copy of it goes up first */
  early?: boolean;
  /** none of the addresses worked (they keep being retried) */
  onFail?: () => void;
};

/** Seconds between rounds of retries; the last one repeats for as long as the
 *  picture is on screen. */
const RETRY_S = [1.2, 2.5, 5, 10, 15];

/** What the list of a page takes on a slow line. */
const LIST_MS = 1200;

function nearScreen(el: Element | null | undefined): boolean {
  if (document.visibilityState !== "visible") return false;
  if (isPlaying() && !el?.checkVisibility({ visibilityProperty: true })) return false;
  return !el || isNear(el);
}

/**
 * The first of `candidates` that loads. What is shown stays until its
 * replacement can be drawn. When nothing loads, every address the owner has
 * given so far is tried again and again while the element is near the screen.
 */
export function usePicture(
  candidates: Array<string | null | undefined>,
  o: Options,
): { shown: Shown | null; onBroken: () => void } {
  const list = candidates.filter((u): u is string => !!u);
  const sig = list.join("\n");
  const { owner, el, hold = false, steady = false, urgent, early = false } = o;
  const [state, setState] = useState<(Shown & { owner: string }) | null>(() => {
    const src = peekPicture(list[0]);
    return src ? { owner, url: list[0], src, width: peekWidth(list[0]), instant: true } : null;
  });
  const [again, setAgain] = useState(0);
  const held = useRef<Picture | null>(null);
  const known = useRef<{ owner: string; urls: string[] }>({ owner, urls: [] });
  const broken = useRef(new Set<string>());
  const onFail = useRef(o.onFail);
  onFail.current = o.onFail;

  useEffect(
    () => () => {
      held.current?.release();
      held.current = null;
    },
    [],
  );

  useEffect(() => {
    if (known.current.owner !== owner) {
      known.current = { owner, urls: [] };
      broken.current.clear();
    }
    if (hold) return;
    const given = sig ? sig.split("\n") : [];
    const urls = [...new Set([...given, ...known.current.urls])];
    known.current.urls = urls;
    if (urls.length === 0) return;

    let alive = true;
    // Looked at only while something has to be downloaded.
    let place: ReturnType<typeof watchSight> | null = null;
    /** A small copy is on its way, or up. */
    let small = false;
    const heavy = isWide(urls[0]);
    const nearness = () => {
      if (!el?.current) return SOON;
      place ??= watchSight(el.current, lookAtLine);
      return [NOW, SOON, SOON_AFTER][place.distance()];
    };
    const rank = () => {
      if (!alive) return NEVER;
      // A page that is not shown has a banner too.
      if (urgent && el?.current && !el.current.checkVisibility()) return LATER;
      if (urgent) return slowLine() ? { first: NOW, whole: NEXT, over: WIDE }[urgent] : NOW;
      // While they rush past, what comes next needs a picture more than these a sharper one.
      return nearness() + (small ? (heavy ? WIDE : SHARP) + (isRushing() ? SOON : 0) : 0);
    };
    let timer = 0;
    let round = 0;
    let full = false;
    const show = (url: string, pic: Picture, early = false) => {
      full ||= !early;
      // Nobody sees it come where it is not in sight yet.
      const instant = (early && isRushing()) || pic.from !== "network" || (place?.distance() ?? 0) > 0;
      const put = () => {
        if (!alive) return pic.release();
        held.current?.release();
        held.current = pic;
        setState((s) => (s && s.owner === owner && s.src === pic.src ? s : { owner, url, src: pic.src, width: pic.width, instant, early }));
      };
      if (held.current) whenCalm(put);
      else put();
    };
    const showEarly = (url: string) => {
      small = true;
      openPicture(url, { rank: () => (alive && !full ? nearness() : NEVER), fleeting: true }).then(
        (pic) => (alive && !full && !held.current ? show(url, pic, true) : pic.release()),
        () => {
          small = false;
          lookAtLine();
        },
      );
    };
    const open = async (url: string): Promise<boolean> => {
      if (broken.current.has(url)) return false;
      try {
        const pic = await openPicture(url, { rank });
        if (!alive) pic.release();
        else show(url, pic);
        return true;
      } catch {
        return false;
      }
    };
    const run = async () => {
      timer = 0;
      // A picture that is already here goes up at once, even when a better
      // address comes before it in the list and still has to be downloaded.
      // On a slow line it is not taken for one that has to come over it, either.
      if ((urls.length > 1 || slowLine()) && onDisk(urls[0]) === undefined) await Promise.race([storeReady, new Promise((r) => setTimeout(r, 600))]);
      const here = urls.findIndex((u) => peekPicture(u) || onDisk(u));
      const copy = early && here < 0 && round === 0 && alive && !held.current && slowLine() ? earlyCopy(urls[0]) : undefined;
      if (copy) showEarly(copy);
      // The list of the page has not come yet, and its first look goes before these bytes.
      if ((urgent === "over" || (copy && heavy)) && here < 0 && slowLine()) await new Promise((r) => setTimeout(r, LIST_MS));
      const drawn = await openInOrder(urls.length, here, steady, async (i) => !alive || open(urls[i]));
      place?.stop();
      place = null;
      if (drawn || !alive) return;
      if (round === 0) onFail.current?.();
      later();
    };
    const later = () => {
      const wait = RETRY_S[Math.min(round, RETRY_S.length - 1)] * 1000;
      timer = window.setTimeout(() => {
        if (!nearScreen(el?.current)) return later();
        round++;
        broken.current.clear();
        void run();
      }, wait);
    };
    const online = () => {
      if (!timer) return;
      window.clearTimeout(timer);
      void run();
    };
    window.addEventListener("online", online);
    void run();
    return () => {
      alive = false;
      place?.stop();
      window.clearTimeout(timer);
      window.removeEventListener("online", online);
    };
  }, [sig, owner, hold, steady, urgent, early, el, again]);

  const shown = state && state.owner === owner ? state : null;
  const shownUrl = shown?.url;
  /** The bytes arrived but do not draw: throw them away and go on to the next. */
  const onBroken = useCallback(() => {
    if (!shownUrl) return;
    discardPicture(shownUrl);
    broken.current.add(shownUrl);
    held.current?.release();
    held.current = null;
    setState(null);
    setAgain((n) => n + 1);
  }, [shownUrl]);
  return { shown, onBroken };
}

/**
 * A wide picture; the poster, which has to be cropped to fill the same place,
 * only while none of the wide ones can be had (they keep being tried).
 */
export function useWidePicture(
  wide: Array<string | null | undefined>,
  poster: string | null | undefined,
  o: Omit<Options, "onFail">,
): { shown: Shown | null; onBroken: () => void } {
  const known = wide.filter((u) => !!u).join("\n");
  const key = `${o.owner}\n${known}`;
  const [failed, setFailed] = useState<string | null>(null);
  const best = usePicture(wide, { ...o, onFail: () => setFailed(key) });
  const spare = usePicture([!known || failed === key ? poster : undefined], { ...o, hold: o.hold || !!best.shown });
  return best.shown ? best : spare;
}
