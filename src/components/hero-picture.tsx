import { useEffect, useRef, useState } from "react";
import { useTitleArt } from "@/lib/anime-art";
import { pictureFocus } from "@/lib/anime-art/focus";
import type { Meta } from "@/lib/cinemeta";
import { bannerSize, earlyCopy, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { usePicture } from "@/lib/image-cache/use-picture";
import { CalmBackdrop } from "./calm-backdrop";

/** A slow network: the small version is good enough to show after this long. */
const SMALL_WILL_DO_MS = 3000;
const FADE_MS = 320;
/** The picture that covers a poster has faded in after this long. */
const COVERED_MS = 1000;

/** An <img> that says when it can be painted without a gap. */
function Drawable({ src, className, style, onDrawable, onBroken, onFaded }: {
  src: string;
  className: string;
  style?: React.CSSProperties;
  onDrawable: () => void;
  onBroken: () => void;
  onFaded?: () => void;
}) {
  const img = useRef<HTMLImageElement>(null);
  const told = useRef({ onDrawable, onBroken });
  told.current = { onDrawable, onBroken };
  useEffect(() => {
    const el = img.current!;
    let alive = true;
    el.decode().then(
      () => alive && told.current.onDrawable(),
      () => alive && el.complete && el.naturalWidth === 0 && told.current.onBroken(),
    );
    return () => {
      alive = false;
    };
  }, [src]);
  return <img ref={img} src={src} alt="" draggable={false} decoding="sync" onTransitionEnd={onFaded} className={className} style={style} />;
}

type Props = {
  fullQuality: boolean;
  /** how wide it is drawn, in pixels of the screen, where that is not the window */
  pixels?: number;
  className?: string;
  hidden?: boolean;
  /** it can be painted: a banner may move to it now */
  onReady?: () => void;
};

/** The picture of a title in a banner: its backdrop, the same one as on its page.
 *  Where there is none that would be sharp, `CalmBackdrop` stands in.
 *  `first` comes before it: the picture of the episode. */
export function HeroPicture({ meta, first, ...props }: Props & { meta: Meta; first?: string }) {
  const { backdrop, part, poster, card, settled } = useTitleArt(meta);
  const [failed, setFailed] = useState<string[]>([]);
  const wide = [...new Set([first, backdrop])].filter((u): u is string => !!u);
  const url = wide.find((u) => !failed.includes(u));
  const none = settled && !url;
  const tell = useRef(props.onReady);
  tell.current = props.onReady;
  // A poster that stood in stays until the picture that came after all covers it.
  const [standIn, setStandIn] = useState(false);
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    if (!none) return;
    setStandIn(true);
    setCovered(false);
    tell.current?.();
  }, [none]);
  useEffect(() => {
    if (none || !standIn || !covered) return;
    const timer = window.setTimeout(() => setStandIn(false), COVERED_MS);
    return () => window.clearTimeout(timer);
  }, [none, standIn, covered]);
  return (
    <>
      {(none || standIn) && <CalmBackdrop owner={meta.id} poster={poster ?? card} part={part} className={props.className} />}
      {/* When all of them failed, all of them go on being tried. */}
      {(url ? [url] : wide).map((u) => (
        <WidePicture
          key={u}
          url={u}
          focus={pictureFocus(meta.id)}
          onFail={() => setFailed((all) => [...all, u])}
          {...props}
          hidden={props.hidden || u !== url}
          onReady={() => {
            setCovered(true);
            if (u === url) tell.current?.();
            else setFailed((all) => all.filter((f) => f !== u));
          }}
        />
      ))}
    </>
  );
}

/**
 * At once when it is on disk; otherwise a small version first, and the sharp one,
 * at the size this window can show, over it.
 */
function WidePicture({ url, focus, fullQuality, pixels, className = "absolute inset-0", hidden = false, onReady, onFail }: Props & { url: string; focus?: string; onFail: () => void }) {
  // Decided once per picture: resizing the window does not download it again.
  const [size] = useState(() => bannerSize(pixels ?? windowPixels(), fullQuality));
  const box = useRef<HTMLDivElement>(null);
  const copy = earlyCopy(url);
  const sharp = usePicture([tmdbSized(url, size)], { owner: url, urgent: copy ? "over" : "whole", el: box, onFail });
  const small = usePicture([copy], {
    owner: url,
    hold: !!sharp.shown,
    urgent: "first",
    el: box,
  });
  const [drawn, setDrawn] = useState<string | null>(null);
  const [smallDrawn, setSmallDrawn] = useState(false);
  const src = sharp.shown?.src;
  const instant = !!sharp.shown?.instant;
  const ready = !!src && drawn === src;
  // The small one stays under the sharp one until that has faded in, which takes
  // longer than it should on a busy PC. The timer is for a fade that never ran.
  const [covered, setCovered] = useState<string | null>(null);
  const whole = ready && (instant || covered === src);
  useEffect(() => {
    if (!ready || instant) return;
    const timer = window.setTimeout(() => setCovered(src!), FADE_MS + 1000);
    return () => window.clearTimeout(timer);
  }, [ready, src, instant]);
  const tell = useRef(onReady);
  tell.current = onReady;
  useEffect(() => {
    if (whole) return tell.current?.();
    if (!smallDrawn) return;
    const timer = window.setTimeout(() => tell.current?.(), SMALL_WILL_DO_MS);
    return () => window.clearTimeout(timer);
  }, [whole, smallDrawn]);
  return (
    <div ref={box} className={`${className} overflow-hidden transition-opacity duration-500`} style={{ opacity: hidden ? 0 : 1, objectPosition: focus }}>
      {small.shown && !whole && (
        <Drawable
          src={small.shown.src}
          onDrawable={() => setSmallDrawn(true)}
          onBroken={small.onBroken}
          className="absolute inset-0 h-full w-full scale-[1.03] object-cover [object-position:inherit] blur-[6px]"
        />
      )}
      {src && (
        <Drawable
          key={src}
          src={src}
          onDrawable={() => setDrawn(src)}
          onBroken={sharp.onBroken}
          onFaded={() => ready && setCovered(src)}
          className="absolute inset-0 h-full w-full object-cover [object-position:inherit]"
          style={instant ? undefined : { opacity: ready ? 1 : 0, transition: `opacity ${FADE_MS}ms cubic-bezier(0.32, 0.72, 0.24, 1)` }}
        />
      )}
    </div>
  );
}
