import { getKept } from "./tmdb-client";

export type StoryArc = {
  id: string;
  name: string;
  order: number;
  episodes: Array<{ season: number; episode: number }>;
};

type GroupsList = {
  results?: Array<{
    id: string;
    name: string;
    type: number;
    group_count: number;
    episode_count: number;
  }>;
};

type GroupDetail = {
  groups?: Array<{
    id: string;
    name: string;
    order: number;
    episodes?: Array<{ season_number: number; episode_number: number }>;
  }>;
};

const STORY_ARCS = 5;
/** Orders of a dubbed version, of a channel or of a disc set. */
const OTHER_RELEASE = /\b(?:dub(?:bed|s)?|english|funimation|netflix|crunchyroll|toonami|blu-?ray|dvd|region(?:al)?|recaps?)\b/i;

const groupIdCache = new Map<number, { id: string; name: string } | null>();
const arcsCache = new Map<string, StoryArc[]>();

export async function tmdbEpisodeGroups(
  key: string,
  tvId: number,
): Promise<{ id: string; name: string } | null> {
  if (groupIdCache.has(tvId)) return groupIdCache.get(tvId) ?? null;
  const data = await getKept<GroupsList>(key, `tv/${tvId}/episode_groups`);
  const arcs = (data?.results ?? []).filter((r) => r.type === STORY_ARCS && !OTHER_RELEASE.test(r.name));
  const pick = arcs.sort((a, b) => (b.group_count ?? 0) - (a.group_count ?? 0))[0] ?? null;
  const out = pick ? { id: pick.id, name: pick.name } : null;
  groupIdCache.set(tvId, out);
  return out;
}

export async function tmdbEpisodeGroup(key: string, groupId: string): Promise<StoryArc[]> {
  const cached = arcsCache.get(groupId);
  if (cached) return cached;
  const data = await getKept<GroupDetail>(key, `tv/episode_group/${groupId}`);
  const arcs: StoryArc[] = (data?.groups ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((g) => ({
      id: g.id,
      name: g.name,
      order: g.order ?? 0,
      episodes: (g.episodes ?? [])
        .map((e) => ({ season: e.season_number, episode: e.episode_number }))
        .filter((e) => Number.isInteger(e.season) && Number.isInteger(e.episode)),
    }))
    .filter((g) => g.episodes.length > 0);
  arcsCache.set(groupId, arcs);
  return arcs;
}
