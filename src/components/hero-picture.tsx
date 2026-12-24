import { useEffect, useRef, useState } from "react";
import { bannerSize, isTmdbPicture, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { usePicture, useWidePicture } from "@/lib/image-cache/use-picture";

/** A slow network: the small version is good enough to show after this long. */
const SMALL_WILL_DO_MS = 3000;
const FADE_MS = 320;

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

/**
 * A banner's picture: at once when it is on disk; otherwise a small version
 * first, and the sharp one, at the size this window can show, over it.
 */
export function HeroPicture({
  owner,
  url,
  fallback,
  fullQuality,
  className = "absolute inset-0",
  hidden = false,
  onReady,
}: {
  owner: string;
  url: string;
  /** drawn when the picture itself cannot be had */
  fallback?: string;
  fullQuality: boolean;
  className?: string;
  hidden?: boolean;
  /** it can be painted: a banner may move to it now */
  onReady?: () => void;
}) {
  // Decided once per picture: resizing the window does not download it again.
  const [size] = useState(() => bannerSize(windowPixels(), fullQuality));
  const sharp = useWidePicture([tmdbSized(url, size)], fallback, { owner: `${owner}|${url}`, urgent: true });
  const small = usePicture([tmdbSized(url, "w300")], {
    owner: `${owner}|${url}`,
    hold: !isTmdbPicture(url) || !!sharp.shown,
    urgent: true,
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
    <div className={`${className} overflow-hidden transition-opacity duration-500`} style={{ opacity: hidden ? 0 : 1 }}>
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
