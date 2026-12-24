import { adultContentHidden } from "@/lib/addons-store/adult-filter";
import { anilistFamily, type AnilistFranchiseNode } from "@/lib/anilist/relations";
import { arrange, family, type Link, type Place, type Placed, type Relation, type Work, type WorkFormat } from "@/lib/anime-franchise";
import type { Meta } from "@/lib/cinemeta";
import { t } from "@/lib/i18n";
import { animeLinks, type AnimeLinks } from "@/lib/providers/anime-links";
import { kitsuToAnilist } from "@/lib/providers/anime-mapping";
import { kitsuOfAnilist, kitsuRelated, parseKitsuId, type KitsuAnimeDetail, type KitsuRelated } from "@/lib/providers/kitsu";

export type FranchiseEntry = {
  meta: Meta;
  year: number;
  startDate?: string;
  episodeCount?: number;
  isCurrent: boolean;
  isUpcoming: boolean;
  place: Place;
};

type Entry = Omit<FranchiseEntry, "isCurrent" | "place">;

/** AniList lets a client wait when it asks too much: Kitsu's relations are here sooner. */
const ANILIST_PATIENCE_MS = 9000;
const KITSU_ROUNDS = 5;
const KITSU_MOST = 60;

const KITSU_FORMATS: Partial<Record<string, WorkFormat>> = {
  tv: "TV",
  ona: "ONA",
  ova: "OVA",
  special: "SPECIAL",
  movie: "MOVIE",
  music: "MUSIC",
};
const KITSU_ROLES: Partial<Record<string, Relation>> = {
  sequel: "SEQUEL",
  prequel: "PREQUEL",
  parent_story: "PARENT",
  full_story: "PARENT",
  side_story: "SIDE_STORY",
  alternative_setting: "BESIDE",
  alternative_version: "BESIDE",
  spinoff: "BESIDE",
};

function isAhead(status: string | undefined, startDate: string | undefined): boolean {
  if (/^(unreleased|upcoming|tba)$/i.test(status ?? "")) return true;
  return !!startDate && new Date(startDate).getTime() > Date.now();
}

function kitsuEntry(id: number, a: KitsuAnimeDetail): Entry {
  return {
    meta: {
      id: `kitsu:${id}`,
      type: a.subtype === "movie" ? "movie" : "series",
      name: a.title,
      poster: a.poster,
      background: a.backdrop,
      description: a.synopsis,
      releaseInfo: a.year,
      imdbRating: a.rating,
    },
    year: parseInt(a.year ?? "", 10) || 0,
    startDate: a.startDate,
    episodeCount: a.episodeCount,
    isUpcoming: isAhead(a.status, a.startDate),
  };
}

function anilistEntry(n: AnilistFranchiseNode, kitsu: number | undefined): Entry {
  return {
    meta: {
      id: kitsu ? `kitsu:${kitsu}` : `anilist:${n.id}`,
      type: n.format === "MOVIE" ? "movie" : "series",
      name: n.name,
      poster: n.poster,
      background: n.banner,
      releaseInfo: n.year != null ? String(n.year) : undefined,
      imdbRating: n.rating,
    },
    year: n.year ?? 0,
    startDate: n.startDate,
    episodeCount: n.episodes,
    isUpcoming: n.upcoming,
  };
}

const linksFor = async (ids: string[]): Promise<Array<AnimeLinks | null>> =>
  Promise.all(ids.map((id) => animeLinks(id).catch(() => null)));

async function fromAnilist(kitsuId: number, root: Entry): Promise<FranchiseEntry[]> {
  const rootId = await kitsuToAnilist(kitsuId);
  if (!rootId) return [];
  const { works: nodes, linksOf } = await anilistFamily(rootId);
  const shown = nodes.filter((n) => n.id === rootId || !n.adult || !adultContentHidden());
  const links = new Map((await linksFor(shown.map((n) => `anilist:${n.id}`))).map((l, i) => [shown[i].id, l]));
  const works = new Map(
    shown.map((n): [number, Work] => [
      n.id,
      { ...n, date: n.startDate, tvdb: links.get(n.id)?.tvdb, tvdbSeason: links.get(n.id)?.tvdbSeason },
    ]),
  );
  const placed = arrange(rootId, works, linksOf);
  const byId = new Map(shown.map((n) => [n.id, n]));
  const kitsuIds = await Promise.all(
    placed.map(({ work }) => links.get(work.id)?.kitsu ?? kitsuOfAnilist(work.id).catch(() => undefined)),
  );
  return entries(placed, rootId, root, (work, i) => anilistEntry(byId.get(work.id)!, kitsuIds[i]));
}

async function fromKitsu(rootId: number, root: Entry, subtype: string | undefined, minutes?: number): Promise<FranchiseEntry[]> {
  const related = new Map<number, KitsuRelated>();
  const links = new Map<number, Link[]>();
  for (let round = 0; round < KITSU_ROUNDS && links.size < KITSU_MOST; round++) {
    const { unknown } = family(rootId, (id) => links.get(id));
    if (unknown.length === 0) break;
    const lists = await Promise.all(unknown.slice(0, KITSU_MOST - links.size).map(async (id) => [id, await kitsuRelated(id)] as const));
    for (const [id, list] of lists) {
      links.set(
        id,
        list.flatMap((r): Link[] => {
          const to = parseKitsuId(r.meta.id);
          const relation = KITSU_ROLES[r.role.toLowerCase()];
          if (!to || !relation) return [];
          related.set(to, r);
          return [{ relation, to }];
        }),
      );
    }
  }
  const ids = [rootId, ...[...related.keys()].filter((id) => id !== rootId)];
  const known = await linksFor(ids.map((id) => `kitsu:${id}`));
  const works = new Map(
    ids.map((id, i): [number, Work] => {
      const r = related.get(id);
      const e = id === rootId ? root : undefined;
      return [
        id,
        {
          id,
          format: KITSU_FORMATS[(id === rootId ? subtype : r?.subtype)?.toLowerCase() ?? ""] ?? null,
          english: e?.meta.name ?? r?.meta.name,
          episodes: e?.episodeCount ?? r?.episodeCount,
          minutes: id === rootId ? minutes : r?.episodeLength,
          date: e?.startDate ?? r?.startDate,
          tvdb: known[i]?.tvdb,
          tvdbSeason: known[i]?.tvdbSeason,
        },
      ];
    }),
  );
  return entries(arrange(rootId, works, (id) => links.get(id)), rootId, root, ({ id }) => {
    const r = related.get(id)!;
    return {
      meta: r.meta,
      year: parseInt(r.startDate ?? "", 10) || 0,
      startDate: r.startDate,
      episodeCount: r.episodeCount,
      isUpcoming: isAhead(r.status, r.startDate),
    };
  });
}

/** One entry for each id, and the page's own as the page itself has it. */
function entries(placed: Placed[], rootId: number, root: Entry, read: (work: Work, i: number) => Entry): FranchiseEntry[] {
  const out = new Map<string, FranchiseEntry>();
  placed.forEach(({ work, place }, i) => {
    const isCurrent = work.id === rootId;
    const entry = isCurrent ? root : read(work, i);
    if (!isCurrent && (out.has(entry.meta.id) || entry.meta.id === root.meta.id || !entry.meta.name)) return;
    out.set(entry.meta.id, { ...entry, isCurrent, place });
  });
  return [...out.values()];
}

/** The seasons, films and related series of an anime, in the order of the picker. */
export async function buildFranchise(kitsuId: number, anime: KitsuAnimeDetail): Promise<FranchiseEntry[]> {
  const root = kitsuEntry(kitsuId, anime);
  const patience = new Promise<FranchiseEntry[]>((go) => setTimeout(() => go([]), ANILIST_PATIENCE_MS));
  const list = await Promise.race([fromAnilist(kitsuId, root).catch(() => []), patience]);
  return list.length > 0 ? list : fromKitsu(kitsuId, root, anime.subtype, anime.episodeLength);
}

const KIND_LABELS = { movie: "Movie", ova: "OVA", special: "Special", series: "Series" } as const;

/** What an entry is called: «الموسم 3 · الجزء 2», with `last` «الموسم 3 من 4 · الجزء 2». */
export function placeLabel(place: Place, last = 0): string {
  if (place.kind === "announced") return "";
  if (place.kind !== "season") return t(KIND_LABELS[place.kind]);
  const { season: n, part, final } = place;
  const season = final ? t("Final Season") : last > 1 ? t("Season {n} of {m}", { n, m: last }) : t("Season {n}", { n });
  return part ? `${season} · ${t("Part {n}", { n: part })}` : season;
}

export const lastSeason = (franchise: FranchiseEntry[]): number =>
  Math.max(0, ...franchise.map(({ place }) => (place.kind === "season" ? place.season : 0)));
