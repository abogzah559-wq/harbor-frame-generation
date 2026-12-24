import { useState, type ReactNode } from "react";
import { Picture } from "./picture";

const FIT = { cover: "", contain: "object-contain!", down: "object-scale-down!" };

/**
 * A picture that fills its (positioned) parent, or `children` when there is none
 * to be had. Nothing stands there while it loads, so an icon does not flash
 * under a logo; and the picture stays mounted, so it still comes when a later
 * try succeeds.
 */
export function PictureOr({
  src,
  owner = src ?? "",
  fit = "cover",
  className = "",
  onFail,
  children,
}: {
  src: string | null | undefined;
  /** what the picture belongs to, when it can get a better address later */
  owner?: string;
  /** "down": whole, and never larger than it is */
  fit?: keyof typeof FIT;
  className?: string;
  onFail?: () => void;
  children?: ReactNode;
}) {
  const [lost, setLost] = useState<string | null>(null);
  return (
    <Picture
      owner={owner}
      sources={[src]}
      className={`${FIT[fit]} ${className}`}
      behind={
        (!src || lost === src) && (
          <span className="absolute inset-0 flex items-center justify-center">{children}</span>
        )
      }
      onFail={() => {
        setLost(src ?? null);
        onFail?.();
      }}
    />
  );
}
