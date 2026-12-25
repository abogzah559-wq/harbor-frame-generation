import type { Meta } from "@/lib/cinemeta";
import { recentPicks, rememberPick } from "@/lib/surprise-me";
import { isMetaWatched } from "@/lib/watched-flag";

type List = (page: number) => Promise<Meta[]>;

/** So many lists are asked before one that was seen already will do. */
const LISTS = 4;
const PAGES = 3;

const anyOf = <T>(all: T[]): T | undefined => all[Math.floor(Math.random() * all.length)];

/** One title out of lists that come in pages: not one that was watched, nor one
 *  that was picked these days, as long as there is another. */
export async function randomTitle(lists: List[]): Promise<Meta | null> {
  const left = [...lists];
  const lately = recentPicks();
  let spare: Meta | undefined;
  for (let n = 0; n < LISTS && left.length > 0; n++) {
    const [list] = left.splice(Math.floor(Math.random() * left.length), 1);
    for (const page of new Set([1 + Math.floor(Math.random() * PAGES), 1])) {
      const metas = (await list(page).catch(() => [])).filter((m) => m?.id);
      const pick = anyOf(metas.filter((m) => !lately.has(m.id) && !isMetaWatched(m.id, m.type)));
      if (pick) {
        rememberPick(pick.id);
        return pick;
      }
      spare ??= anyOf(metas);
    }
  }
  return spare ?? null;
}
