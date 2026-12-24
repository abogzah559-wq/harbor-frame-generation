/** A story as plain text: sources add tags and notes about who wrote it. */
export function cleanStory(text: string | null | undefined): string {
  return (text ?? "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\(Source:[^)]*\)/gi, "")
    .replace(/\[Written by[^\]]*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}
