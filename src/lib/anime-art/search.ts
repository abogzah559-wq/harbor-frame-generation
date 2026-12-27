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

/** A service that lets one wait has not answered: AniList takes few questions a minute,
 *  and then a page would wait for its turn. What it says later is there for the next search. */
const LATE_MS = 4000;

function inTime<T>(answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("late")), LATE_MS);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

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
    const answers = await Promise.all(ask.map((source) => inTime(source(links, keys)).catch(missed)));
    for (const pictures of answers) found.push(...(pictures ?? []));
  }
  return { ids: links.ids, picture: best(found, slot), complete };
}
