import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { openInOrder } from "./in-order";
import { discardPicture, isPlaying, onDisk, openPicture, peekPicture, storeReady, type OpenOptions, type Picture } from "./index";

export type Shown = { url: string; src: string; /** no need to fade it in */ instant: boolean };

type Options = OpenOptions & {
  /** what the picture belongs to: another owner starts from nothing, a new
   *  address for the same owner replaces the old picture once it is ready */
  owner: string;
  /** the element it is drawn in: failed pictures are only retried near the screen */
  el?: RefObject<Element | null>;
  /** do not load yet */
  hold?: boolean;
  /** a picture that is already here is not replaced by a better one that has to
   *  be downloaded first */
  steady?: boolean;
  /** none of the addresses worked (they keep being retried) */
  onFail?: () => void;
};

/** Seconds between rounds of retries; the last one repeats for as long as the
 *  picture is on screen. */
const RETRY_S = [1.2, 2.5, 5, 10, 15, 15, 15, 30, 60];

function nearScreen(el: Element | null | undefined): boolean {
  if (document.visibilityState !== "visible") return false;
  if (isPlaying() && !el?.checkVisibility({ visibilityProperty: true })) return false;
  if (!el) return true;
  const r = el.getBoundingClientRect();
  const h = window.innerHeight;
  return r.width > 0 && r.bottom > -h && r.top < 2 * h && r.right > -400 && r.left < window.innerWidth + 400;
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
  const { owner, el, hold = false, steady = false, urgent, keepWidth } = o;
  const [state, setState] = useState<(Shown & { owner: string }) | null>(() => {
    const src = peekPicture(list[0]);
    return src ? { owner, url: list[0], src, instant: true } : null;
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
    let timer = 0;
    let round = 0;
    const show = (url: string, pic: Picture) => {
      held.current?.release();
      held.current = pic;
      setState((s) =>
        s && s.owner === owner && s.src === pic.src ? s : { owner, url, src: pic.src, instant: pic.from !== "network" },
      );
    };
    const open = async (url: string): Promise<boolean> => {
      if (broken.current.has(url)) return false;
      try {
        const pic = await openPicture(url, { urgent, keepWidth });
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
      if (urls.length > 1 && onDisk(urls[0]) === undefined) await Promise.race([storeReady, new Promise((r) => setTimeout(r, 600))]);
      const here = urls.findIndex((u) => peekPicture(u) || onDisk(u));
      if (await openInOrder(urls.length, here, steady, async (i) => !alive || open(urls[i]))) return;
      if (!alive) return;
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
      window.clearTimeout(timer);
      window.removeEventListener("online", online);
    };
  }, [sig, owner, hold, steady, urgent, keepWidth, el, again]);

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
