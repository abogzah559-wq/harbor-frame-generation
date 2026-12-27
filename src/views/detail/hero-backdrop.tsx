import { useEffect, useRef, useState } from "react";
import { PosterBackdrop } from "@/components/poster-backdrop";
import { pictureFocus } from "@/lib/anime-art/focus";
import { forgetHeroArt } from "@/lib/hero-art";
import { bannerSize, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { usePicture } from "@/lib/image-cache/use-picture";

/** One that is here already comes in faster than one that was waited for. */
const FADE_MS = { here: 260, late: 520 };

/** `onCovering`: it hides what is behind it. */
function Layer({ url, focus, onCovering, onFail }: { url: string; focus?: string; onCovering: () => void; onFail: () => void }) {
  const [size] = useState(() => bannerSize(windowPixels(), true));
  const { shown, onBroken } = usePicture([tmdbSized(url, size)], { owner: url, urgent: "whole", onFail });
  const [ready, setReady] = useState(false);
  const covers = useRef(onCovering);
  covers.current = onCovering;
  const fade = shown?.instant ? FADE_MS.here : FADE_MS.late;
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => covers.current(), fade);
    return () => window.clearTimeout(timer);
  }, [ready, fade]);
  if (!shown) return null;
  return (
    <img
      key={shown.src}
      src={shown.src}
      alt=""
      decoding="async"
      onLoad={() => setReady(true)}
      onError={onBroken}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity ${ready ? "opacity-100" : "opacity-0"}`}
      style={{ objectPosition: focus, transitionDuration: `${fade}ms` }}
    />
  );
}

/** The picture across the top of a title's page, at the size this window can
 *  show. Another one fades in over it. While there is none the poster stands in. */
export function HeroBackdrop({ url, owner, poster }: { url?: string; owner: string; poster?: string }) {
  const [layers, setLayers] = useState<{ id: number; url: string }[]>(() => (url ? [{ id: 0, url }] : []));
  const [bare, setBare] = useState(!url);
  const nextId = useRef(1);
  useEffect(() => {
    if (!url) return;
    setLayers((prev) =>
      prev[prev.length - 1]?.url === url ? prev : [...prev, { id: nextId.current++, url }],
    );
  }, [url]);
  const settle = (id: number) => {
    setBare(false);
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      return idx > 0 ? prev.slice(idx) : prev;
    });
  };
  const fail = () => {
    setBare(layers.length === 1);
    forgetHeroArt(owner);
  };
  return (
    <>
      {bare && <PosterBackdrop owner={owner} poster={poster} />}
      {layers.map((l) => (
        <Layer key={l.id} url={l.url} focus={pictureFocus(owner)} onCovering={() => settle(l.id)} onFail={fail} />
      ))}
    </>
  );
}
