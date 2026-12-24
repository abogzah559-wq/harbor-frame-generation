import { placeInTitle, TATWEEL } from "@/lib/kashida";

/**
 * A title: in the long letter forms of Thmanyah, and a short one also with one
 * of its words drawn out. index.css draws both, the tatweel only while the font
 * and the setting are on, so the text itself is always the original. This is
 * the only place that draws letters out. `max` is for places with little room,
 * `place` for a word whose place is known: the number of letters before it.
 */
export function Kashida({ children, max = 3, place }: { children: string; max?: 1 | 2 | 3; place?: number }) {
  const at = place ?? placeInTitle(children);
  if (at == null) return <span className="title-long">{children}</span>;
  const roomy = children.length <= 7 ? 3 : children.length <= 14 ? 2 : 1;
  return (
    // One element, so that a flex button does not space the parts apart.
    <span className="title-long">
      {children.slice(0, at)}
      <i data-kashida={TATWEEL.repeat(Math.min(max, roomy))} />
      {children.slice(at)}
    </span>
  );
}
