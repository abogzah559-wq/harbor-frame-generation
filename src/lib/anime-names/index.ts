/**
 * The name of an anime is written in Arabic letters as it is said, never
 * translated: «مونستر», not «وحش». The known ones are in a table, by the ids
 * they have on every site; the rest are written by the sounds of their
 * Japanese name.
 */
import { splitSeason } from "@/lib/anime-season";
import { t } from "@/lib/i18n";
import { safeFetch } from "@/lib/safe-fetch";
import { arabicNameHas, arabicWords } from "@/lib/search-relevance";
import { isRomaji, romajiInArabic } from "./romaji";
import { FAMILIES, PIECES, SHOWS, WORKS } from "./table";
import { foreignName } from "./people";
import { foreignWord } from "./words";

const FAMILY_NAMES = FAMILIES.split("|");

let table: Map<string, string> | null = null;

function load(): Map<string, string> {
  if (table) return table;
  table = new Map();
  const pieces = PIECES.split("|");
  const name = (family: string, piece = "0") => {
    const more = pieces[Number(piece)];
    return FAMILY_NAMES[Number(family)] + (more && (more.startsWith("(") ? ` ${more}` : ` · ${more}`));
  };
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

let works: Array<{ anilist: number; family: string; words: string[] }> | null = null;

/** The AniList ids of the anime that are shown under this name: those that are
 *  called exactly so, then those that begin with it, each from the oldest. Where
 *  there are none, those that have it somewhere. */
export function animeByName(typed: string, most: number): number[] {
  works ??= WORKS.split(";").flatMap((row) => {
    const [anilist, , , family] = row.split(",");
    const name = anilist && animeNameById(`anilist:${anilist}`);
    return name ? [{ anilist: Number(anilist), family: arabicWords(FAMILY_NAMES[Number(family)]).join(" "), words: arabicWords(name) }] : [];
  });
  const wanted = arabicWords(typed).join(" ");
  const hits = works.filter((w) => arabicNameHas(w.words, typed));
  const first = [...hits.filter((w) => w.family === wanted), ...hits.filter((w) => w.family !== wanted && w.family.startsWith(wanted))];
  return (first.length > 0 ? first : hits).slice(0, most).map((w) => w.anilist);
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

/** A character, or who speaks for them, in Arabic letters; as it came when a part
 *  of the name is of no language known here. */
export const personInArabic = (name: string): string =>
  romajiInArabic(name, (w) => foreignName(w) ?? foreignWord(w)) ?? name;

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
