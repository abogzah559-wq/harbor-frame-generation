import { useEffect, useState, type ButtonHTMLAttributes, type ComponentProps, type CSSProperties, type ReactNode, type Ref } from "react";
import { FitText } from "./fit-text";
import { Picture } from "./picture";

const ASPECT = { wide: "aspect-[16/9]", tall: "aspect-[2/3]", low: "aspect-[5/4]" };

/**
 * A picture tile that comes forward under the mouse: collections, folders,
 * genres, languages. All of them are this one, so all of them move alike.
 *
 * The button itself never moves, so the mouse cannot fall off its edge and make
 * the card jump back and forth. What moves is the layer inside, with its shadow;
 * the picture is clipped to the rounded face. Only transform and opacity change
 * (.harbor-tile in index.css).
 */
export function TileCard({
  ref,
  shape = "wide",
  faceClassName = "bg-surface",
  faceStyle,
  children,
  ...button
}: {
  ref?: Ref<HTMLButtonElement>;
  shape?: keyof typeof ASPECT;
  faceClassName?: string;
  faceStyle?: CSSProperties;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "style">) {
  return (
    <button
      ref={ref}
      type="button"
      {...button}
      className={`harbor-tile relative block w-full flex-shrink-0 cursor-pointer rounded-xl text-start ${ASPECT[shape]}`}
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

/** The tile's picture, from disk when it was shown before. Hovering puts things
 *  above it and never changes it. `behind` is there until the picture is, for
 *  pictures that carry the name of the tile. */
export function TilePicture({
  url,
  spare = [],
  ...picture
}: Omit<ComponentProps<typeof Picture>, "sources" | "keepWidth"> & { url: string | null | undefined; spare?: Array<string | null | undefined> }) {
  return <Picture {...picture} sources={[url, ...spare]} keepWidth={KEEP_WIDTH} />;
}

/** A name standing where a picture that says it belongs. It waits a moment, so
 *  a picture that comes from disk is never announced. */
export function TileName({ children }: { children: string }) {
  return (
    <span className="picture-name absolute inset-0 flex items-center justify-center p-4 text-center font-display text-heading font-bold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)]">
      <FitText lines={2}>{children}</FitText>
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
