import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNear } from "@/lib/visibility";

/** After this long everything is mounted, near the screen or not: scrolling
 *  down later finds the rows in place. Their pictures still wait until near. */
const ALL_MS = 800;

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
    const timer = window.setTimeout(() => setLate(true), ALL_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (near || late) return <>{children}</>;
  return (
    <div ref={ref} style={{ minHeight }} aria-hidden>
      {fallback}
    </div>
  );
}
