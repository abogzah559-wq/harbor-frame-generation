/**
 * How a name is set where it is shown large (components/title-plate.tsx), the
 * way the names on film posters are: a name in two parts as a large first line
 * with the rest small under it, a long one as two lines of the same width, the
 * shorter one larger. Never three lines of one size, and nothing left out.
 *
 * Pure functions. Widths are those of the text at its full size.
 */

/** Between a name and what it says more: "Name: More", "Name · الموسم 2". */
const BETWEEN = /\s*[:：]\s+|\s+[-–—|·•]\s+/;

/** Names that have such a sign inside: "Mission: Impossible". */
const WHOLE = /^(?:mission\s*[:：]\s+impossible|(?:ال)?مهمة\s*[:：]\s+(?:ال)?مستحيلة)/i;

export type Parts = { main: string; sep: string; sub: string };

export function partsOf(name: string): Parts {
  const whole = name.trim();
  const from = whole.match(WHOLE)?.[0].length ?? 0;
  const at = whole.slice(from).match(BETWEEN);
  const main = at ? whole.slice(0, from + at.index!).trim() : whole;
  const sub = at ? whole.slice(from + at.index! + at[0].length).trim() : "";
  return main.length > 1 && sub.length > 1 ? { main, sep: at![0], sub } : { main: whole, sep: "", sub: "" };
}

/** Not left at the end of a line: they belong to the word after them. */
const LEADS = new Set(
  "في من على إلى عن مع أو ثم لا ما يا كل بين بلا حتى عند ذا ذي أون أوف إن آند أند تو أت باي فور فروم آ the a an of in on at to and or for from with by no my".split(" "),
);
/** Not at the start of one: Japanese hangs them on the word before. */
const TRAILS = new Set("نو ني وو وا غا دي مو تو كا يو no ni wo wa ga de mo to ka".split(" "));

/** One line smaller is better than two as long as it is not much smaller. */
const ONE_LINE = 0.82;
/** The smaller line against the larger one. Closer together they are set alike. */
const BEST = 0.72;
const ALIKE = 0.92;
/** Further apart they are no longer read as one name. */
const UNEVEN = 0.5;

export type Line = { text: string; /** share of the full size */ size: number };

const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

/** Where a name is best broken in two, as the number of words before it. */
export function breakAt(words: string[], widths: number[], space: number): number {
  let best = 1;
  let least = Infinity;
  for (let k = 1; k < words.length; k++) {
    const [a, b] = [sum(widths.slice(0, k)) + space * (k - 1), sum(widths.slice(k)) + space * (words.length - k - 1)];
    const cost =
      Math.abs(Math.log(Math.min(a, b) / Math.max(a, b) / BEST)) +
      (a > b ? 0.15 : 0) +
      (LEADS.has(words[k - 1].toLowerCase()) ? 0.5 : 0) +
      (TRAILS.has(words[k].toLowerCase()) ? 0.5 : 0);
    if (cost < least) [best, least] = [k, cost];
  }
  return best;
}

/**
 * The lines of a name in `room`. `whole`: how wide it is in one line, a word
 * that is drawn out included.
 */
export function linesOf(words: string[], widths: number[], space: number, whole: number, room: number): Line[] {
  const one = [{ text: words.join(" "), size: Math.min(1, room / whole) }];
  if (words.length < 2 || one[0].size >= ONE_LINE) return one;
  const k = breakAt(words, widths, space);
  const [a, b] = [sum(widths.slice(0, k)) + space * (k - 1), sum(widths.slice(k)) + space * (words.length - k - 1)];
  const width = Math.min(room, a, b);
  const sizes = [width / a, width / b];
  const ratio = Math.min(...sizes) / Math.max(...sizes);
  if (ratio > ALIKE) sizes.fill(Math.min(...sizes));
  // One very long word beside a short one: as wide as that, it would be tiny.
  if (ratio < UNEVEN) {
    const same = Math.min(1, room / Math.max(a, b));
    if (same < one[0].size * 1.1) return one;
    sizes.fill(same);
  }
  return [
    { text: words.slice(0, k).join(" "), size: sizes[0] },
    { text: words.slice(k).join(" "), size: sizes[1] },
  ];
}

/** What a name says more, under it. */
const SUB = 0.42;

/** Its size: as wide as the name above when it is nearly that wide by itself. */
export function subSize(width: number, above: number, room: number, least: number): number {
  const flush = above / width;
  const size = flush > SUB * 0.8 && flush < SUB * 1.25 ? flush : SUB;
  return Math.max(least, Math.min(size, (room / width) * (width * size > room * 1.35 ? 2 : 1)));
}
