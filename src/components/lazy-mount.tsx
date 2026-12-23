import { useEffect, useRef, useState, type ReactNode } from "react";
import { whenNear } from "@/lib/visibility";

export function LazyMount({
  children,
  fallback,
  rootMargin = "900px",
  minHeight = 240,
}: {
  children: ReactNode;
  fallback?: ReactNode;
  rootMargin?: string;
  minHeight?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (shown) return;
    const el = ref.current;
    if (!el) return;
    const stop = whenNear(el, () => setShown(true), rootMargin);
    const safety = window.setTimeout(() => setShown(true), 800);
    return () => {
      stop();
      window.clearTimeout(safety);
    };
  }, [shown, rootMargin]);

  if (shown) return <>{children}</>;
  return (
    <div ref={ref} style={{ minHeight }} aria-hidden>
      {fallback}
    </div>
  );
}
