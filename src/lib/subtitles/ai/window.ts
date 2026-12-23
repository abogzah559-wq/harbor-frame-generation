/** Decides which lines to translate next from where the viewer is. */

/** 0: not translated, 1: quick (Google), 2: Gemini. */
export type Level = 0 | 1 | 2;

export type PlanLine = {
  start: number;
  end: number;
  level: Level;
  /** On its way to the quick translator. */
  quickAsked: boolean;
  /** On its way as part of a block. */
  blockAsked: boolean;
};

export const QUICK_LINES = 15;
const QUICK_SPAN_SEC = 60;
/** Always this much translated in front of the viewer. */
export const AHEAD_SEC = 5 * 60;
/** And this much per request, so each request carries many lines. */
export const BLOCK_SEC = 6 * 60;
const BLOCK_LINES = 130;
/** A line about to disappear is not worth a request. */
const LATE_SEC = 0.4;

const near = (lines: PlanLine[], pos: number) => {
  let i = lines.findIndex((l) => l.end > pos + LATE_SEC);
  if (i < 0) i = lines.length;
  return i;
};

/** The next lines without any Arabic: these cannot wait. */
export function quickLines(lines: PlanLine[], pos: number): number[] {
  const out: number[] = [];
  for (let i = near(lines, pos); i < lines.length && out.length < QUICK_LINES; i++) {
    if (lines[i].start > pos + QUICK_SPAN_SEC) break;
    if (lines[i].level === 0 && !lines[i].quickAsked) out.push(i);
  }
  return out;
}

export type Block = { lines: number[]; until: number };

/**
 * The next block that brings lines up to `want`, or null while enough is
 * translated in front of the viewer. `knownTo`: the file has been read up to
 * here. A block waits until its lines have been read, unless `hurry`.
 */
export function nextBlock(
  lines: PlanLine[],
  pos: number,
  want: Level,
  knownTo: number,
  hurry = false,
  maxLines = BLOCK_LINES,
): Block | null {
  const missing = (l: PlanLine) => l.level < want && !l.blockAsked && !(want === 1 && l.quickAsked);
  let i = near(lines, pos);
  while (i < lines.length && !missing(lines[i])) i++;
  if (i >= lines.length) return null;
  const first = lines[i].start;
  if (first > pos + AHEAD_SEC) return null;
  const until = Math.max(first, pos) + BLOCK_SEC;
  const out: number[] = [];
  for (; i < lines.length && lines[i].start < until && out.length < maxLines; i++) {
    if (missing(lines[i])) out.push(i);
  }
  if (knownTo < until && out.length < maxLines && !hurry) return null;
  return { lines: out, until };
}

/** Seconds in front of the viewer in which every line has Arabic. */
export function readyAhead(lines: PlanLine[], pos: number, knownTo: number): number {
  for (let i = near(lines, pos); i < lines.length; i++) {
    if (lines[i].level === 0) return Math.max(0, lines[i].start - pos);
  }
  return Math.max(0, knownTo - pos);
}

export type Span = [from: number, to: number];

/** Parts of the file that have been read, merged when they touch. */
export function addSpan(spans: Span[], from: number, to: number): Span[] {
  if (!(to > from)) return spans;
  const out: Span[] = [];
  let [a, b] = [from, to];
  for (const s of spans) {
    if (s[1] < a - 0.5 || s[0] > b + 0.5) out.push(s);
    else {
      a = Math.min(a, s[0]);
      b = Math.max(b, s[1]);
    }
  }
  out.push([a, b]);
  return out.sort((x, y) => x[0] - y[0]);
}

/** How far the file has been read without a gap from `pos`; `pos` itself when it has not. */
export function readUntil(spans: Span[], pos: number): number {
  const s = spans.find(([a, b]) => a <= pos + 0.5 && b > pos);
  return s ? s[1] : pos;
}
