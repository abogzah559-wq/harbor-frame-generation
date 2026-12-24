import { useEffect, useRef, useState } from "react";
import { PosterBackdrop } from "@/components/poster-backdrop";
import { pictureFocus } from "@/lib/anime-art/focus";
import { bannerSize, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { usePicture } from "@/lib/image-cache/use-picture";

function Layer({ url, focus, onReady, onFail }: { url: string; focus?: string; onReady: () => void; onFail: () => void }) {
  const [size] = useState(() => bannerSize(windowPixels(), true));
  const { shown, onBroken } = usePicture([tmdbSized(url, size)], { owner: url, urgent: true, onFail });
  const [ready, setReady] = useState(false);
  const done = () => {
    setReady(true);
    onReady();
  };
  if (!shown) return null;
  return (
    <img
      key={shown.src}
      src={shown.src}
      alt=""
      decoding="async"
      onLoad={done}
      onError={onBroken}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}
      style={{ objectPosition: focus }}
    />
  );
}

/** The picture across the top of a title's page, at the size this window can
 *  show. Another one fades in over it. Without one the poster stands in. */
export function HeroBackdrop({ url, owner, poster }: { url?: string; owner: string; poster?: string }) {
  const [layers, setLayers] = useState<{ id: number; url: string }[]>(() => (url ? [{ id: 0, url }] : []));
  const [failed, setFailed] = useState<string | null>(null);
  const nextId = useRef(1);
  useEffect(() => {
    if (!url) return;
    setLayers((prev) =>
      prev[prev.length - 1]?.url === url ? prev : [...prev, { id: nextId.current++, url }],
    );
  }, [url]);
  const settle = (id: number) =>
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      return idx > 0 ? prev.slice(idx) : prev;
    });
  return (
    <>
      {(!url || failed === url) && <PosterBackdrop owner={owner} poster={poster} />}
      {layers.map((l) => (
        <Layer key={l.id} url={l.url} focus={pictureFocus(owner)} onReady={() => settle(l.id)} onFail={() => setFailed(l.url)} />
      ))}
    </>
  );
}
