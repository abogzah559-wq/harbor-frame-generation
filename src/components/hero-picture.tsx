import { bannerSize, isTmdbPicture, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { usePicture, useWidePicture } from "@/lib/image-cache/use-picture";
import { useState } from "react";

/**
 * A banner's picture: at once when it is on disk; otherwise a small version
 * first, and the sharp one, at the size this window can show, over it.
 */
export function HeroPicture({
  owner,
  url,
  fallback,
  fullQuality,
  className,
  hidden = false,
}: {
  owner: string;
  url: string;
  /** drawn when the picture itself cannot be had */
  fallback?: string;
  fullQuality: boolean;
  className: string;
  hidden?: boolean;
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
  const ready = !!sharp.shown && drawn === sharp.shown.src;
  return (
    <div className={`${className} overflow-hidden transition-opacity duration-500`} style={{ opacity: hidden ? 0 : 1 }}>
      {small.shown && !ready && (
        <img
          src={small.shown.src}
          alt=""
          decoding="async"
          onError={small.onBroken}
          className="absolute inset-0 h-full w-full scale-[1.03] object-cover [object-position:inherit] blur-[6px]"
        />
      )}
      {sharp.shown && (
        <img
          key={sharp.shown.src}
          src={sharp.shown.src}
          alt=""
          decoding="async"
          onLoad={() => setDrawn(sharp.shown!.src)}
          onError={sharp.onBroken}
          className="absolute inset-0 h-full w-full object-cover [object-position:inherit]"
          style={
            sharp.shown.instant
              ? undefined
              : { opacity: ready ? 1 : 0, transition: "opacity 320ms cubic-bezier(0.32, 0.72, 0.24, 1)" }
          }
        />
      )}
    </div>
  );
}
