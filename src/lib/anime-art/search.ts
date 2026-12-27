import { animeLinks, toLinks } from "@/lib/providers/anime-links";
import { best, isSharp, SLOTS, type Found, type Kind } from "./choose";
import { SOURCES, type Keys } from "./sources";

export type Answer = {
  /** all the ids of the title */
  ids: string[];
  /** the best there is, large enough or not */
  picture: Found | null;
  /** every source that was needed has answered */
  complete: boolean;
};

/** Looks for the poster or the backdrop of an anime. `pixels`: how many a card needs.
 *  Never rejects. */
export async function search(kind: Kind, id: string, keys: Keys, pixels?: number): Promise<Answer> {
  let complete = true;
  const missed = () => {
    complete = false;
    return null;
  };
  const links = (await animeLinks(id).catch(missed)) ?? toLinks(id);
  const slot = SLOTS[kind];
  const found: Found[] = [];
  for (const { least, ask } of SOURCES[kind]) {
    if (found.some((p) => isSharp(p, { ...slot, least: pixels ?? least }))) continue;
    const answers = await Promise.all(ask.map((source) => source(links, keys).catch(missed)));
    for (const pictures of answers) found.push(...(pictures ?? []));
  }
  return { ids: links.ids, picture: best(found, slot), complete };
}
