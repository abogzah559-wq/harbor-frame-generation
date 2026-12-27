import { startTransition, useEffect, useRef, useState, type ReactNode } from "react";
import { whenCalm } from "@/lib/calm";
import { turns } from "@/lib/turns";
import { useNear } from "@/lib/visibility";

/** After this long everything is mounted, near the screen or not: scrolling
 *  down later finds the rows in place. Their pictures still wait until near.
 *  One part after another, and not while the page is moving fast. */
const ALL_MS = 800;
const inTurn = turns(1);

export function LazyMount({
  children,
  fallback,
  minHeight = 240,
}: {
  children: ReactNode;
  fallback?: ReactNode;
  minHeight?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNear(ref);
  const [late, setLate] = useState(false);
  useEffect(() => {
    let leave = () => {};
    const mount = () => startTransition(() => setLate(true));
    const timer = window.setTimeout(() => (leave = whenCalm(() => (leave = inTurn(mount)))), ALL_MS);
    return () => {
      window.clearTimeout(timer);
      leave();
    };
  }, []);

  const here = near || late;
  return (
    // What is far from the screen is neither laid out nor painted (index.css).
    // A part that turns out to have nothing to show leaves no gap.
    <div ref={ref} className={`harbor-far ${here ? "empty:hidden" : ""}`} style={{ containIntrinsicHeight: `auto ${minHeight}px`, minHeight: here ? undefined : minHeight }} aria-hidden={!here}>
      {here ? children : fallback}
    </div>
  );
}
