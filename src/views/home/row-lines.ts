/**
 * Which rows stand on one line. A row with too few cards to fill the page would
 * leave the rest of its line empty, so the next row of posters begins right
 * after it, in the columns that are left. No row is hidden for being short.
 */

/** A row on its line, and how many of the page's columns it has. */
export type Placed<T> = { row: T; columns: number };

/** Under this share of the page's width a row does not count as filling it. */
const FULL = 0.75;
/** A title needs the room of two posters. */
const LEAST = 2;

/** `cards`: how many a row has, or null when it always has a line of its own. */
export function rowLines<T>(rows: T[], columns: number, cards: (row: T) => number | null): Array<Placed<T>[]> {
  const lines: Array<Placed<T>[]> = [];
  const taken = new Set<T>();
  const isShort = (n: number) => n < columns * FULL;
  rows.forEach((row, i) => {
    if (taken.has(row)) return;
    const own = cards(row);
    if (own == null || !isShort(own)) return void lines.push([{ row, columns }]);
    const line = [{ row, columns: Math.max(LEAST, own) }];
    let room = columns - line[0].columns;
    for (const next of rows.slice(i + 1)) {
      if (room < LEAST) break;
      const n = taken.has(next) ? null : cards(next);
      if (n == null) continue;
      const share = Math.min(room, Math.max(LEAST, n));
      line.push({ row: next, columns: share });
      taken.add(next);
      room -= share;
    }
    // Nothing after it: it goes on the line of the last long row before it.
    if (line.length === 1) {
      const before = [...lines].reverse().find((l) => l.length === 1 && cards(l[0].row) != null);
      if (before) {
        const share = Math.min(line[0].columns, columns - LEAST);
        before[0] = { row: before[0].row, columns: columns - share };
        before.push({ row, columns: share });
        return;
      }
    }
    lines.push(line);
  });
  return lines;
}
