import { useState } from "react";
import { FitText } from "@/components/fit-text";
import { partsOf } from "@/lib/title-lines";

/** Longer parts than these do not fit in a line of their own under a card. */
const MAIN = 26;
const SUB = 34;

/**
 * The name under a card. "Name: More" is written as on a poster, the name in one
 * line and what it says more in a quieter one under it, and not run together
 * over two lines. Any other name takes up to two lines of about the same length,
 * and so does one with a part that has no room in a line of its own.
 */
export function CardName({ className = "", quiet = "text-ink-muted", children }: { className?: string; /** colour of the second line */ quiet?: string; children: string }) {
  const { main, sep, sub } = partsOf(children);
  const [tight, setTight] = useState<string | null>(null);
  if (!sub || main.length > MAIN || sub.length > SUB || tight === children) {
    return (
      <FitText as="p" data-no-translate lines={2} className={className}>
        {children}
      </FitText>
    );
  }
  return (
    <p data-no-translate className={`card-name min-w-0 ${className}`}>
      <FitText min={0.85} onCut={() => setTight(children)}>
        {main}
      </FitText>
      <span className="sr-only">{sep}</span>
      <FitText min={0.85} onCut={() => setTight(children)} className={`font-normal ${quiet}`}>
        {sub}
      </FitText>
    </p>
  );
}
