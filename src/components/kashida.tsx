import { placeInTitle, TATWEEL } from "@/lib/kashida";

/** Where a title is drawn out, and by how much. */
export function kashidaIn(text: string, max: 1 | 2 | 3 = 3, place?: number): { at: number; tatweel: string } | null {
  const at = place ?? placeInTitle(text);
  const roomy = text.length <= 7 ? 3 : text.length <= 14 ? 2 : 1;
  return at == null ? null : { at, tatweel: TATWEEL.repeat(Math.min(max, roomy)) };
}

/**
 * A title: in the long letter forms of Thmanyah, and a short one also with one
 * of its words drawn out. index.css draws both, the tatweel only while the font
 * and the setting are on, so the text itself is always the original. This is
 * the only place that draws letters out. `max` is for places with little room,
 * `place` for a word whose place is known: the number of letters before it.
 */
export function Kashida({ children, max = 3, place }: { children: string; max?: 1 | 2 | 3; place?: number }) {
  const long = kashidaIn(children, max, place);
  if (!long) return <span className="title-long">{children}</span>;
  return (
    // One element, so that a flex button does not space the parts apart.
    <span className="title-long">
      {children.slice(0, long.at)}
      <i data-kashida={long.tatweel} />
      {children.slice(long.at)}
    </span>
  );
}
