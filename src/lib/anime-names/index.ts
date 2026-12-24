/**
 * The name of an anime is written in Arabic letters as it is said, never
 * translated: «مونستر», not «وحش». The known ones are in a table, by the ids
 * they have on every site; the rest are written by the sounds of their
 * Japanese name.
 */
import { splitSeason } from "@/lib/anime-season";
import { t } from "@/lib/i18n";
import { safeFetch } from "@/lib/safe-fetch";
import { isRomaji, romajiInArabic } from "./romaji";
import { FAMILIES, PIECES, SHOWS, WORKS } from "./table";
import { foreignWord } from "./words";

const ANIME_ID = /^(kitsu|mal|anilist|anidb):\d/;

/** The ids of the anime sites: what they stand for is always an anime. */
export const isAnimeId = (id: string): boolean => ANIME_ID.test(id);

let table: Map<string, string> | null = null;

function load(): Map<string, string> {
  if (table) return table;
  table = new Map();
  const families = FAMILIES.split("|");
  const pieces = PIECES.split("|");
  const name = (family: string, piece?: string) => families[Number(family)] + (piece ? ` · ${pieces[Number(piece)]}` : "");
  for (const row of WORKS.split(";")) {
    const [anilist, mal, kitsu, family, piece] = row.split(",");
    const whole = name(family, piece);
    if (anilist) table.set(`anilist:${anilist}`, whole);
    if (mal) table.set(`mal:${mal}`, whole);
    if (kitsu) table.set(`kitsu:${kitsu}`, whole);
  }
  for (const row of SHOWS.split(";")) {
    const [id, family, piece] = row.split(",");
    table.set(id.startsWith("tt") ? id : `tmdb:${id}`, name(family, piece));
  }
  return table;
}

/** The name of an anime by any id of it. Not for one that is not in the table. */
export function animeNameById(id: string): string | undefined {
  const known = load();
  return known.get(id) ?? known.get(id.match(/^(tt\d+|(?:kitsu|mal|anilist):\d+):/)?.[1] ?? "");
}

/** What TMDB calls a title, or the name of the anime it is. */
export const tmdbName = (kind: "movie" | "tv", id: number, name: string): string => animeNameById(`tmdb:${kind}:${id}`) ?? name;

const WORD = /[\p{Script=Latin}'’]+/gu;

/** Foreign words nobody has written down here, by their sound. null: nobody
 *  could be reached. */
async function bySound(words: string[]): Promise<Map<string, string> | null> {
  try {
    const res = await safeFetch(
      `https://inputtools.google.com/request?itc=ar-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8&text=${encodeURIComponent(words.join(" "))}`,
    );
    if (!res.ok) return null;
    const [state, answer] = (await res.json()) as [string, Array<[string, string[]]>];
    const said = state === "SUCCESS" ? (answer?.[0]?.[1]?.[0] ?? "").split(" ") : [];
    return said.length === words.length ? new Map(words.map((w, i) => [w, said[i]])) : new Map();
  } catch {
    return null;
  }
}

/** The name written by its sounds. null: nobody could be asked about a word of
 *  it; undefined: it cannot be written. */
export async function animeNameBySound(title: string): Promise<string | null | undefined> {
  const { base, season, part, final, subtitle } = splitSeason(title);
  const whole = subtitle ? `${base}: ${subtitle}` : base;
  const strange = [...new Set((whole.match(WORD) ?? []).map((w) => w.toLowerCase()))].filter((w) => foreignWord(w) === undefined && !isRomaji(w));
  const asked = strange.length > 0 ? await bySound(strange) : new Map<string, string>();
  if (!asked) return null;
  const name = romajiInArabic(whole, (w) => foreignWord(w) ?? asked.get(w));
  if (!name) return undefined;
  return [
    name,
    final ? t("Final Season") : season && season > 1 && t("Season {n}", { n: season }),
    part && t("Part {n}", { n: part }),
  ]
    .filter(Boolean)
    .join(" · ");
}
