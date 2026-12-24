/** The beginning of a longer text, up to the end of a sentence where one ends in
 *  its second half. Nothing is put after it: where it is shown it fades out. */
export function excerpt(text: string, max: number): string {
  const whole = text.trim();
  if (whole.length <= max) return whole;
  const start = whole.slice(0, max);
  const end = Math.max(...[...start.matchAll(/[.!?؟](?=\s)/g)].map((m) => m.index));
  return end >= max / 2 ? start.slice(0, end + 1) : start;
}
