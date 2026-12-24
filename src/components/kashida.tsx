import { placeInTitle, TATWEEL } from "@/lib/kashida";

/**
 * A short title with one of its words drawn out. index.css draws the tatweel,
 * and only while the Thmanyah font and the setting are on, so the text itself
 * is always the original. `max` is for places with little room.
 */
export function Kashida({ children, max = 3 }: { children: string; max?: 1 | 2 | 3 }) {
  const at = placeInTitle(children);
  if (at == null) return children;
  const roomy = children.length <= 7 ? 3 : children.length <= 14 ? 2 : 1;
  return (
    // One element, so that a flex button does not space the parts apart.
    <span>
      {children.slice(0, at)}
      <i data-kashida={TATWEEL.repeat(Math.min(max, roomy))} />
      {children.slice(at)}
    </span>
  );
}
