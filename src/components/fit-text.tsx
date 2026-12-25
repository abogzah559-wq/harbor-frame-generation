import { useLayoutEffect, useRef, type CSSProperties, type ElementType, type ReactNode } from "react";
import { measure, watch, type Fit } from "@/lib/fit-text";

/**
 * A name that is shown whole. It takes up to `lines` lines, then gets smaller,
 * down to `min` of its size. Only when that is not enough does its last line
 * fade out at the edge, and the whole name shows under the mouse. Never dots.
 * A name in Latin letters is read from the left, but stays on the side its card
 * is written from.
 */
export function FitText({
  as: Tag = "span",
  lines = 1,
  min = 0.78,
  className = "",
  style,
  dir = "auto",
  onCut,
  children,
  ...rest
}: {
  as?: ElementType;
  lines?: 1 | 2 | 3;
  min?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  id?: string;
  /** "auto": by the name's own letters */
  dir?: "auto" | "ltr" | "rtl";
  title?: string;
  /** the text has no room, for who can write it another way */
  onCut?: () => void;
  "data-no-translate"?: boolean;
}) {
  const box = useRef<HTMLElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const fit = useRef<Fit | null>(null);
  const measured = useRef<string | null>(null);
  const told = useRef(onCut);
  told.current = onCut;
  useLayoutEffect(() => {
    const f: Fit = { box: box.current!, text: text.current!, lines, min, cut: () => told.current?.() };
    fit.current = f;
    return watch(f);
  }, [lines, min]);
  useLayoutEffect(() => {
    const now = `${className}\n${style?.fontSize}\n${text.current!.textContent}`;
    if (measured.current !== null && measured.current !== now) measure(fit.current!);
    measured.current = now;
  });
  return (
    <Tag ref={box} dir={dir} className={`fit-text ${lines === 1 ? "fit-one" : ""} ${className}`} style={{ ...style, "--lines": lines } as CSSProperties} {...rest}>
      <span ref={text} className="block">
        {children}
      </span>
    </Tag>
  );
}
