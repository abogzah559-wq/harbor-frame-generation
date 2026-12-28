import { Fragment, useEffect, useRef, useState, type CSSProperties, type ImgHTMLAttributes, type ReactNode, type RefObject } from "react";
import { usePicture } from "@/lib/image-cache/use-picture";
import { fills } from "@/lib/image-cache/tmdb-size";
import { useNear, widthSeen } from "@/lib/visibility";

/**
 * The two ways a picture gets on screen. The rule is the same everywhere:
 * whatever is on screen, and one row below it, is loaded by itself; what fails
 * is tried again for as long as it is in view, and its other addresses too.
 * Nothing waits for the mouse, and no picture is hidden until something says it
 * has loaded: it fades in by itself and is there whatever happens to the events.
 */

type Entrance = "fade" | "blur" | "off";
/** `small`: as wide as it is drawn, where it does not fill its place. `early`: a small
 *  copy that stands in for a moment, larger by as much as its soft edge takes. */
type Layer = { owner: string; src: string; small?: number; early?: boolean; comes: boolean };

/** Fills its (positioned) parent. The picture before stays under the new one
 *  until that has faded in. */
export function Picture({
  owner,
  sources,
  entrance = "fade",
  className = "",
  style,
  behind,
  near: known,
  width,
  steady,
  onSmall,
  onFail,
}: {
  /** what the picture belongs to: another owner starts from nothing */
  owner: string;
  /** best first; the others stand in when it cannot be had */
  sources: Array<string | null | undefined>;
  entrance?: Entrance;
  className?: string;
  style?: CSSProperties;
  /** what is there until the picture is */
  behind?: ReactNode;
  /** when the parent knows already whether it is near the screen */
  near?: boolean;
  /** how wide its place is, when the parent has measured that already */
  width?: number;
  /** what is here already is not replaced by a better one from the network */
  steady?: boolean;
  /** Never drawn larger than it is: a picture that is too small for its place
   *  stands at its own size over itself out of focus. Told how wide it is, and how wide it should be. */
  onSmall?: (width: number, pixels: number) => void;
  onFail?: () => void;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const near = useNear(box, known);
  const { shown, onBroken } = usePicture(sources, { owner, el: box, hold: !near, steady, early: true, onFail });
  const small = useSmall(box, onSmall && shown && !shown.early ? shown.width : undefined, onSmall, width);
  const top: Layer | null = shown && { owner, src: shown.src, small, early: shown.early, comes: !shown.instant && entrance !== "off" };
  // What came before stays until what is over it has come: the next one can be here while
  // the last one is still fading in.
  const [before, setBefore] = useState<Layer[]>([]);
  const [settled, setSettled] = useState("");
  const layers = before.filter((l) => l.owner === owner && l.src !== top?.src);
  if (top) layers.push(top);
  if (layers.length !== before.length || layers.some((l, i) => l.src !== before[i].src || l.small !== before[i].small)) setBefore(layers);
  const done = (src: string) => {
    setSettled(src);
    setBefore((all) => all.slice(Math.max(0, all.findIndex((l) => l.src === src))));
  };
  const broken = () => {
    setBefore((all) => all.filter((l) => l.src !== top?.src));
    onBroken();
  };
  const covered = layers.some((l) => l.src === settled);
  return (
    <span ref={box} aria-hidden className="absolute inset-0 block">
      {!covered && behind}
      {layers.map((layer) => {
        const { src, small, early } = layer;
        const comes = layer.comes ? `picture-${entrance}` : "";
        return (
          <Fragment key={src}>
            <img
              src={src}
              alt=""
              draggable={false}
              decoding="sync"
              onLoad={comes ? undefined : () => done(src)}
              onAnimationEnd={(e) => (entrance === "blur" && e.animationName === "picture-in") || done(src)}
              data-early={early || undefined}
              onError={layer === top ? broken : undefined}
              className={`absolute object-cover ${early && !small ? "-inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] max-w-none blur-[3px]" : "inset-0 h-full w-full"} ${comes} ${small ? "scale-125 blur-xl" : className}`}
              style={style}
            />
            {small && <img src={src} alt="" draggable={false} decoding="sync" className={`absolute inset-0 m-auto h-full object-contain ${comes}`} style={{ width: `min(100%, ${small}px)` }} />}
          </Fragment>
        );
      })}
    </span>
  );
}

/** The width in the page's pixels at which a picture is as large as it is, when
 *  its place is wider than that. */
function useSmall(box: RefObject<Element | null>, width: number | undefined, tell?: (width: number, pixels: number) => void, known?: number): number | undefined {
  const place = width ? (known ?? widthSeen(box.current) ?? 0) * window.devicePixelRatio : 0;
  const small = !!width && !fills(width, place);
  useEffect(() => {
    if (small) tell?.(width, place);
  }, [small, width, place, tell]);
  return small ? width / window.devicePixelRatio : undefined;
}

const NOTHING = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/** In the flow of the page, sized by its classes like a plain <img>: logos,
 *  portraits, small covers. */
export function PictureImg({
  src,
  spare,
  onFail,
  className = "",
  ref,
  ...rest
}: Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet" | "loading" | "decoding" | "onError"> & {
  src: string | null | undefined;
  spare?: string | null;
  onFail?: () => void;
  ref?: RefObject<HTMLImageElement | null>;
}) {
  const own = useRef<HTMLImageElement>(null);
  const el = ref ?? own;
  const near = useNear(el);
  const { shown, onBroken } = usePicture([src, spare], { owner: src ?? "", el, hold: !near, onFail });
  return (
    <img
      alt=""
      draggable={false}
      {...rest}
      ref={el}
      src={shown?.src ?? NOTHING}
      decoding="sync"
      onError={shown ? onBroken : undefined}
      className={`${shown && !shown.instant ? "picture-fade" : ""} ${className}`}
    />
  );
}
