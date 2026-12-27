import { useEffect, useRef, useState } from "react";
import { CalmBackdrop } from "@/components/calm-backdrop";
import { pictureFocus } from "@/lib/anime-art/focus";
import type { Sized } from "@/lib/anime-art/kept";
import { forgetHeroArt } from "@/lib/hero-art";
import { bannerSize, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { usePicture } from "@/lib/image-cache/use-picture";
import { useElapsed } from "@/lib/use-elapsed";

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

/** A picture smaller than its place, on its own colours. */
function PartLayer({ owner, part, onCovering }: { owner: string; part: Sized; onCovering: () => void }) {
  const [ready, setReady] = useState(false);
  return (
    <div
      className={`absolute inset-0 transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}
      onTransitionEnd={(e) => e.target === e.currentTarget && onCovering()}
    >
      <CalmBackdrop owner={owner} part={part} onReady={() => setReady(true)} />
    </div>
  );
}

/** On its way for this long, and what stands in comes up behind it. */
const LATE_MS = 400;

type Drawn = { id: number; url: string; part?: Sized };

/** The picture across the top of a title's page, at the size this window can
 *  show. Another one fades in over it. `part`: the one there is where none is large
 *  enough. Until one is there, and where there is none, the poster stands in, sharp. */
export function HeroBackdrop({ url, part, owner, poster }: { url?: string; part?: Sized; owner: string; poster?: string }) {
  const next = url ?? part?.url;
  const [layers, setLayers] = useState<Drawn[]>(() => (next ? [{ id: 0, url: next, part: url ? undefined : part }] : []));
  const [bare, setBare] = useState(true);
  const nextId = useRef(1);
  const late = useElapsed(bare && !!next, LATE_MS);
  useEffect(() => {
    if (!next) return;
    setLayers((prev) =>
      prev[prev.length - 1]?.url === next ? prev : [...prev, { id: nextId.current++, url: next, part: url ? undefined : part }],
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next]);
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
      {bare && (!next || late) && <CalmBackdrop owner={owner} poster={poster} />}
      {layers.map((l) =>
        l.part ? (
          <PartLayer key={l.id} owner={owner} part={l.part} onCovering={() => settle(l.id)} />
        ) : (
          <Layer key={l.id} url={l.url} focus={pictureFocus(owner)} onCovering={() => settle(l.id)} onFail={fail} />
        ),
      )}
    </>
  );
}
