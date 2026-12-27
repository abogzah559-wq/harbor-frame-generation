import { isRushing } from "@/lib/calm";
import { turns } from "@/lib/turns";

/** Cards past the visible ones that are drawn with a row, on both sides. */
export const AHEAD = 3;
/** Once somebody moves along the row: that many widths of it, the way it goes. */
export const WIDTHS_AHEAD = 2;

/** Cards are drawn a few per frame: a whole width of them at once would hold the movement up. */
const inTurn = turns(() => (isRushing() ? 1 : 2));

/**
 * Which cards of a row have been reached. Worked out from where the row stands, so
 * that no card has to be watched: a front page has hundreds of them, and each one
 * watched costs time in every frame of the page's own scrolling.
 */
export class RowReach {
  private from = 0;
  private to = 0;
  private waiting = new Map<number, Set<() => void>>();

  /** In columns: where the row stands, how many it shows, and which way it moves. */
  move(at: number, shows: number, way: -1 | 0 | 1): void {
    const ahead = way ? Math.max(AHEAD, WIDTHS_AHEAD * shows) : AHEAD;
    this.from = Math.floor(at - (way < 0 ? ahead : AHEAD));
    this.to = Math.ceil(at + shows + (way > 0 ? ahead : AHEAD));
    const middle = at + shows / 2;
    const due = [...this.waiting.keys()].filter((c) => this.has(c)).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    for (const column of due) {
      const calls = this.waiting.get(column)!;
      this.waiting.delete(column);
      inTurn(() => calls.forEach((call) => call()));
    }
  }

  has(column: number): boolean {
    return column >= this.from && column < this.to;
  }

  /** Calls back once, when the card is reached. */
  when(column: number, call: () => void): () => void {
    if (this.has(column)) {
      call();
      return () => {};
    }
    const calls = this.waiting.get(column) ?? new Set();
    this.waiting.set(column, calls.add(call));
    return () => {
      calls.delete(call);
      if (calls.size === 0 && this.waiting.get(column) === calls) this.waiting.delete(column);
    };
  }
}
