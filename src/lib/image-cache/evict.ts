/** `at`: last shown. `saved`: when the bytes were downloaded. */
export type Entry = { size: number; at: number; saved: number };

/** The pictures to drop, least recently shown first, so that the cache is back
 *  under 90% of its limits. Nothing is dropped while it is within them. */
export function pickEvictions(entries: Map<string, Entry>, maxBytes: number, maxEntries: number): string[] {
  let bytes = 0;
  for (const e of entries.values()) bytes += e.size;
  let count = entries.size;
  if (bytes <= maxBytes && count <= maxEntries) return [];
  const out: string[] = [];
  for (const [url, e] of [...entries].sort((a, b) => a[1].at - b[1].at)) {
    if (bytes <= maxBytes * 0.9 && count <= maxEntries * 0.9) break;
    out.push(url);
    bytes -= e.size;
    count--;
  }
  return out;
}
