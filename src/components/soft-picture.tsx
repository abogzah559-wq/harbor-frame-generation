import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePicture } from "@/lib/image-cache/use-picture";
import { useNear } from "@/lib/visibility";

const WIDTH = 128;
const HEIGHT = 72;

/**
 * A picture so far out of focus that only its colours are left. It is drawn once,
 * on a small canvas, and stretched: a CSS blur of this size is worked out again
 * for every frame in which something moves on it or over it, which on a window of
 * 1920 pixels held up each of the first frames of a page for a quarter of a second.
 */
export function SoftPicture({
  owner,
  sources,
  blur,
  zoom = 1.25,
  saturate = 1,
  className = "",
  behind,
}: {
  owner: string;
  /** best first; the others stand in when it cannot be had */
  sources: Array<string | null | undefined>;
  /** how far each point spreads, in pixels of the page, as in CSS */
  blur: number;
  /** the edges, where nothing spreads in from outside, are left out */
  zoom?: number;
  saturate?: number;
  className?: string;
  /** what is there until the picture is */
  behind?: ReactNode;
}) {
  const el = useRef<HTMLCanvasElement>(null);
  const near = useNear(el);
  const { shown, onBroken } = usePicture(sources, { owner, el, hold: !near });
  const src = shown?.src;
  const [drawn, setDrawn] = useState<string | null>(null);
  const broken = useRef(onBroken);
  broken.current = onBroken;
  useEffect(() => {
    if (!src) return;
    let alive = true;
    const img = new Image();
    img.src = src;
    img.decode().then(
      () => {
        const on = el.current?.getContext("2d");
        if (!alive || !on) return;
        const stretched = Math.max(el.current!.clientWidth / WIDTH, el.current!.clientHeight / HEIGHT) || 1;
        const scale = Math.max(WIDTH / img.naturalWidth, HEIGHT / img.naturalHeight) * zoom;
        const [w, h] = [img.naturalWidth * scale, img.naturalHeight * scale];
        on.filter = `blur(${blur / stretched}px) saturate(${saturate})`;
        on.imageSmoothingQuality = "high";
        on.clearRect(0, 0, WIDTH, HEIGHT);
        on.drawImage(img, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
        setDrawn(owner);
      },
      () => alive && broken.current(),
    );
    return () => {
      alive = false;
    };
  }, [src, owner, blur, zoom, saturate]);
  const there = drawn === owner;
  return (
    <span aria-hidden className="absolute inset-0 block">
      {behind}
      <canvas
        ref={el}
        width={WIDTH}
        height={HEIGHT}
        className={`absolute inset-0 h-full w-full object-cover ${there ? (shown?.instant ? "" : "picture-fade") : "opacity-0"} ${className}`}
      />
    </span>
  );
}
