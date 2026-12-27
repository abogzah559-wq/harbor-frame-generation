import { useState, type CSSProperties } from "react";
import type { Sized } from "@/lib/anime-art/kept";
import { usePicture } from "@/lib/image-cache/use-picture";
import { posterPlate } from "./poster";
import { SoftPicture } from "./soft-picture";

/**
 * Where a title has no wide picture that would fill the place sharply. The largest
 * it has is drawn at its own size on the side away from the text, and melts into
 * its colours; without one its poster stands there. Nothing is ever enlarged.
 */
export function CalmBackdrop({ owner, poster, part, className = "absolute inset-0", onReady }: {
  owner: string;
  poster?: string;
  part?: Sized;
  className?: string;
  /** the picture itself is up, or for a poster: its colours */
  onReady?: () => void;
}) {
  return (
    <div aria-hidden data-calm={part ? "part" : "poster"} className={`${className} harbor-calm overflow-hidden bg-canvas`}>
      <div className="absolute inset-0 opacity-60">
        <SoftPicture
          owner={owner}
          sources={[part?.url ?? poster]}
          blur={90}
          saturate={1.2}
          behind={<span className="absolute inset-0" style={{ background: posterPlate(owner) }} />}
        />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-canvas/10 via-canvas/25 to-canvas/80" />
      {part ? <OwnSize key={part.url} {...part} onReady={onReady} /> : poster && <SharpPoster owner={owner} poster={poster} />}
    </div>
  );
}

const pixels = (n: number) => `${Math.floor(n / window.devicePixelRatio)}px`;

function OwnSize({ url, width, height, onReady }: Sized & { onReady?: () => void }) {
  const { shown, onBroken } = usePicture([url], { owner: url, urgent: "whole" });
  const [ready, setReady] = useState(false);
  if (!shown) return null;
  // On a very large screen little is left of it when half of it fades.
  const small = width / window.devicePixelRatio < window.innerWidth / 2;
  return (
    <img
      src={shown.src}
      alt=""
      decoding="async"
      onLoad={() => {
        setReady(true);
        onReady?.();
      }}
      onError={onBroken}
      className={`harbor-calm-part absolute end-0 top-0 object-cover object-top transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}
      style={{ "--own-width": pixels(width), "--own-height": pixels(height), "--whole": small ? "68%" : "45%" } as CSSProperties}
    />
  );
}

function SharpPoster({ owner, poster }: { owner: string; poster: string }) {
  const { shown, onBroken } = usePicture([poster], { owner, urgent: "first" });
  const [size, setSize] = useState<{ src: string; height: number } | null>(null);
  if (!shown) return null;
  return (
    <div className="harbor-calm-poster absolute inset-y-0 flex items-center">
      <img
        src={shown.src}
        alt=""
        decoding="async"
        onLoad={(e) => setSize({ src: shown.src, height: e.currentTarget.naturalHeight })}
        onError={onBroken}
        className={`w-auto rounded-2xl ring-1 ring-white/10 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.8)] transition-[opacity,height] duration-300 ${size ? "opacity-100" : "opacity-0"}`}
        style={{ "--own-height": size ? pixels(size.height) : "0px" } as CSSProperties}
      />
    </div>
  );
}
