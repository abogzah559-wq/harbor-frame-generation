import { useRef, useState, type CSSProperties, type ImgHTMLAttributes, type ReactNode, type RefObject } from "react";
import { usePicture } from "@/lib/image-cache/use-picture";
import { useNear } from "@/lib/visibility";

/**
 * The two ways a picture gets on screen. The rule is the same everywhere:
 * whatever is on screen, and one row below it, is loaded by itself; what fails
 * is tried again for as long as it is in view, and its other addresses too.
 * Nothing waits for the mouse, and no picture is hidden until something says it
 * has loaded: it fades in by itself and is there whatever happens to the events.
 */

type Entrance = "fade" | "blur" | "off";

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
  onFail?: () => void;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const near = useNear(box, known);
  const { shown, onBroken } = usePicture(sources, { owner, el: box, hold: !near, onFail });
  const [settled, setSettled] = useState<{ owner: string; src: string } | null>(null);
  const under = settled?.owner === owner && settled.src !== shown?.src ? settled.src : undefined;
  const moves = !!shown && !shown.instant && entrance !== "off";
  const done = () => shown && setSettled({ owner, src: shown.src });
  const covered = !!settled && settled.owner === owner;
  return (
    <span ref={box} aria-hidden className="absolute inset-0 block">
      {!covered && behind}
      {[under, shown?.src].map(
        (src) =>
          src && (
            <img
              key={src}
              src={src}
              alt=""
              draggable={false}
              decoding="sync"
              onLoad={src === under || moves ? undefined : done}
              onAnimationEnd={(e) => (entrance === "blur" && e.animationName === "picture-in") || src === under || done()}
              onError={src === under ? undefined : onBroken}
              className={`absolute inset-0 h-full w-full object-cover ${moves && src !== under ? `picture-${entrance}` : ""} ${className}`}
              style={style}
            />
          ),
      )}
    </span>
  );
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
