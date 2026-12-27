/** The name an episode has in the list of the show. */
export type EpisodeTitle = { episode: number; title: string };

const PART = /(?:^|\s)(?:\(?(?:part|pt|parte|teil|partie)\s?(\d|one|two|three|i{1,3})\)?|\((\d)\))(?=\s|$)/gi;
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, i: 1, ii: 2, iii: 3 };

const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}()]+/gu, " ")
    .trim();

/** The name without its part, its article and its signs. */
export const bareTitle = (text: string) =>
  plain(text)
    .replace(PART, " ")
    .replace(/[()]/g, " ")
    .replace(/^(?:the|a|an) /, "")
    .replace(/\s+/g, " ")
    .trim();

export const partsOf = (text: string): number[] =>
  [...plain(text).matchAll(PART)].map((m) => Number(m[1] ?? m[2]) || WORDS[(m[1] ?? "").toLowerCase()] || 0).filter(Boolean);

/** With the part, however it is written: "Fun Run (1)" is "Fun Run: Part 1". */
export const fullTitle = (text: string) => `${bareTitle(text)}#${partsOf(text)[0] ?? ""}`;

/** Too short or too common to tell one episode from another. */
export const tells = (title: string) => title.length >= 4 && !/^(?:episode|chapter|part)(?: \d+)?$/.test(title);

/**
 * The episodes whose name stands in the name of a file: usually one, two for the
 * halves of one story ("Fun Run (1)", "Fun Run (2)"), none when it has no title.
 */
export function saidEpisodes(rest: string, titles: EpisodeTitle[] | undefined): number[] {
  if (!titles?.length || !rest) return [];
  const text = ` ${bareTitle(rest)} `;
  let longest = "";
  const groups = new Map<string, EpisodeTitle[]>();
  for (const t of titles) {
    const title = bareTitle(t.title);
    if (!tells(title)) continue;
    groups.set(title, [...(groups.get(title) ?? []), t]);
    if (title.length > longest.length && text.includes(` ${title} `)) longest = title;
  }
  if (!longest) return [];
  const found = groups.get(longest)!;
  if (found.length < 2) return found.map((t) => t.episode);
  const parts = partsOf(rest);
  const narrowed = found.filter((t) => parts.includes(partsOf(t.title)[0] ?? 0));
  return (narrowed.length > 0 ? narrowed : found).map((t) => t.episode);
}
