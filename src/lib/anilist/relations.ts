import { lruSet } from "@/lib/cache";
import { family, type Link, type LinksOf, type Relation, type WorkFormat } from "@/lib/anime-franchise";
import { kitsuToAnilist } from "@/lib/providers/anime-mapping";
import { anilistRequest } from "./client";

const WORK = `id type format episodes duration status averageScore seasonYear isAdult
  title { english romaji userPreferred }
  coverImage { extraLarge }
  bannerImage
  startDate { year month day }`;

/** Two steps along the relations in one question: AniList takes 30 in a minute. */
const FAMILY_QUERY = `query ($ids: [Int]) {
  Page(perPage: 50) {
    media(id_in: $ids, type: ANIME) {
      ${WORK}
      relations { edges { relationType(version: 2) node {
        ${WORK}
        relations { edges { relationType(version: 2) node { id type } } }
      } } }
    }
  }
}`;
const AT_ONCE = 50;
const MAX_QUESTIONS = 7;
const REMEMBERED = 1500;

const RELATIONS: Partial<Record<string, Relation>> = {
  SEQUEL: "SEQUEL",
  PREQUEL: "PREQUEL",
  PARENT: "PARENT",
  SIDE_STORY: "SIDE_STORY",
  ALTERNATIVE: "BESIDE",
  SPIN_OFF: "BESIDE",
};

type RawDate = { year: number | null; month: number | null; day: number | null };
type RawEdge<N> = { relationType: string | null; node: N | null };
type RawRef = { id: number; type: string };
type RawWork = RawRef & {
  format: WorkFormat | null;
  episodes: number | null;
  duration: number | null;
  status: string | null;
  averageScore: number | null;
  seasonYear: number | null;
  isAdult: boolean | null;
  title: { english: string | null; romaji: string | null; userPreferred: string | null };
  coverImage: { extraLarge: string | null } | null;
  bannerImage: string | null;
  startDate: RawDate | null;
};
type With<N> = { relations: { edges: Array<RawEdge<N>> } | null };
type FamilyResponse = { Page: { media: Array<RawWork & With<RawWork & With<RawRef>>> } };

export type AnilistFranchiseNode = {
  id: number;
  format: WorkFormat | null;
  english?: string;
  romaji?: string;
  name: string;
  poster?: string;
  banner?: string;
  episodes?: number;
  minutes?: number;
  year?: number;
  startDate?: string;
  rating?: string;
  upcoming: boolean;
  adult: boolean;
};

const nodes = new Map<number, AnilistFranchiseNode>();
const links = new Map<number, Link[]>();

function fmtDate(d: RawDate | null): string | undefined {
  if (!d?.year) return undefined;
  const mm = String(d.month ?? 1).padStart(2, "0");
  const dd = String(d.day ?? 1).padStart(2, "0");
  return `${d.year}-${mm}-${dd}`;
}

function toNode(n: RawWork): AnilistFranchiseNode {
  return {
    id: n.id,
    format: n.format,
    english: n.title.english?.trim() || undefined,
    romaji: n.title.romaji?.trim() || undefined,
    name: (n.title.english ?? n.title.romaji ?? n.title.userPreferred ?? "").trim(),
    poster: n.coverImage?.extraLarge ?? undefined,
    banner: n.bannerImage ?? undefined,
    episodes: n.episodes ?? undefined,
    minutes: n.duration ?? undefined,
    year: n.seasonYear ?? n.startDate?.year ?? undefined,
    startDate: fmtDate(n.startDate),
    rating:
      typeof n.averageScore === "number" && n.averageScore > 0
        ? (n.averageScore / 10).toFixed(1)
        : undefined,
    upcoming: n.status === "NOT_YET_RELEASED",
    adult: n.isAdult === true,
  };
}

function remember(work: RawWork & With<RawRef>): void {
  lruSet(nodes, work.id, toNode(work), REMEMBERED);
  const out = (work.relations?.edges ?? []).flatMap(({ relationType, node }): Link[] => {
    const relation = RELATIONS[relationType ?? ""];
    return relation && node?.type === "ANIME" ? [{ relation, to: node.id }] : [];
  });
  lruSet(links, work.id, out, REMEMBERED);
}

/** Everything AniList relates to an anime. Rejects when it cannot be asked. */
export async function anilistFamily(rootId: number): Promise<{ works: AnilistFranchiseNode[]; linksOf: LinksOf }> {
  const linksOf: LinksOf = (id) => links.get(id);
  for (let asked = 0; asked < MAX_QUESTIONS; asked++) {
    const { unknown } = family(rootId, linksOf);
    if (unknown.length === 0) break;
    const ids = unknown.slice(0, AT_ONCE);
    const { Page } = await anilistRequest<FamilyResponse>(FAMILY_QUERY, { ids }, undefined, true);
    for (const work of Page.media) {
      remember(work);
      for (const { node } of work.relations?.edges ?? []) if (node?.type === "ANIME") remember(node);
    }
    // What it does not know any more is not asked for again.
    for (const id of ids) if (!links.has(id)) lruSet(links, id, [], REMEMBERED);
  }
  return { works: family(rootId, linksOf).ids.flatMap((id) => nodes.get(id) ?? []), linksOf };
}

/** The others of the same series, without those that only tell it another way. */
export async function anilistFranchise(kitsuId: number): Promise<AnilistFranchiseNode[]> {
  const root = await kitsuToAnilist(kitsuId).catch(() => null);
  if (!root) return [];
  const { linksOf } = await anilistFamily(root).catch(() => ({ linksOf: undefined }));
  if (!linksOf) return [];
  const own = family(root, (id) => linksOf(id)?.filter((l) => l.relation !== "BESIDE"));
  return own.ids.filter((id) => id !== root).flatMap((id) => nodes.get(id) ?? []);
}
