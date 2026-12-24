import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode, type Ref } from "react";
import { usePicture } from "@/lib/image-cache/use-picture";

/**
 * A picture tile that comes forward under the mouse (collections, folders).
 *
 * The button itself never moves, so the mouse cannot fall off its edge and make
 * the card jump back and forth. What moves is the layer inside, with its shadow;
 * the picture is clipped to the rounded face. Only transform and opacity change
 * (.harbor-tile in index.css).
 */
export function TileCard({
  ref,
  portrait = false,
  faceClassName = "bg-surface",
  faceStyle,
  children,
  ...button
}: {
  ref?: Ref<HTMLButtonElement>;
  portrait?: boolean;
  faceClassName?: string;
  faceStyle?: CSSProperties;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "style">) {
  return (
    <button
      ref={ref}
      type="button"
      {...button}
      className={`harbor-tile relative block w-full flex-shrink-0 cursor-pointer rounded-xl text-start ${portrait ? "aspect-[2/3]" : "aspect-[16/9]"}`}
    >
      <span className="harbor-tile-body absolute inset-0 block rounded-xl">
        <span
          className={`harbor-tile-face no-glass absolute inset-0 block rounded-xl border border-edge-soft bg-clip-padding ${faceClassName}`}
          style={faceStyle}
        >
          {children}
        </span>
      </span>
    </button>
  );
}

/** Folder covers come at up to 1920 px; tiles are drawn at a third of that. */
const KEEP_WIDTH = 960;

/** The tile's picture, from disk when it was shown before. Once drawn it stays
 *  drawn: hovering puts things above it and never hides it. `missing` stands in
 *  when it cannot be had, for pictures that carry the name of the tile. */
export function TilePicture({
  owner,
  url,
  className = "",
  style,
  missing,
}: {
  owner: string;
  url: string;
  missing?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { shown, onBroken } = usePicture([url], { owner, el: box, keepWidth: KEEP_WIDTH, onFail: () => setFailed(url) });
  const [drawn, setDrawn] = useState<string | null>(null);
  return (
    <span ref={box} className="absolute inset-0 block">
      {!shown && failed === url && missing}
      {shown && (
        <img
          src={shown.src}
          alt=""
          draggable={false}
          decoding="async"
          onLoad={() => setDrawn(shown.src)}
          onError={onBroken}
          className={`absolute inset-0 h-full w-full object-cover ${className}`}
          style={{
            ...style,
            ...(shown.instant ? undefined : { opacity: drawn ? undefined : 0, transition: "opacity 300ms ease-out" }),
          }}
        />
      )}
    </span>
  );
}

/** The animated picture of a hovered tile: loaded on the first hover and laid
 *  over the cover once it can be painted. The cover stays underneath. */
export function TileHoverPicture({ url, active, style }: { url: string; active: boolean; style?: CSSProperties }) {
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (active) return setMounted(true);
    // Taken out after it has faded: a large animation costs memory while it runs.
    const timer = window.setTimeout(() => {
      setMounted(false);
      setReady(false);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [active]);
  useEffect(() => setReady(false), [url]);
  if (!mounted) return null;
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      onLoad={(e) => {
        const img = e.currentTarget;
        img.decode().then(
          () => setReady(true),
          () => {},
        );
      }}
      className="harbor-tile-over absolute inset-0 h-full w-full object-cover"
      style={{ ...style, opacity: active && ready ? 1 : 0 }}
    />
  );
}
