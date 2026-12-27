import { isAnimeId } from "@/lib/anime-id";
import type { Meta } from "@/lib/cinemeta";
import { tmdbSeasonTitles } from "@/lib/providers/tmdb";
import { loadCinemetaEpisodes, tmdbNumbered } from "@/lib/series-episodes";
import type { PlayEpisode } from "@/lib/view";
import type { EpisodeHint } from "./episode-file";
import { bareTitle, tells, type EpisodeTitle } from "./episode-titles";

/** An episode of the list that releases are numbered by. */
export type Listed = EpisodeTitle & { season: number };

/** The numbers alone, when nothing more is known in time. */
export function plainHint(episode: PlayEpisode | undefined): EpisodeHint | undefined {
  if (!episode) return undefined;
  const mapped = episode.imdbSeason != null && episode.imdbEpisode != null;
  const ownList = episode.kitsuStreamId != null && !mapped;
  const shift = mapped ? episode.episode - episode.imdbEpisode! : 0;
  return {
    season: mapped ? episode.imdbSeason! : (episode.season ?? null),
    episode: mapped ? episode.imdbEpisode! : (episode.episode ?? null),
    entryEpisode: episode.kitsuStreamId != null || mapped ? episode.episode : null,
    unsure: ownList,
    own: (n) => (n + shift > 0 ? n + shift : null),
  };
}

const absoluteOf = (listed: Listed[], season: number, episode: number): number | null => {
  const at = listed.filter((e) => e.season >= 1).findIndex((e) => e.season === season && e.episode === episode);
  return at < 0 ? null : at + 1;
};

const titleAt = (list: EpisodeTitle[], episode: number) => bareTitle(list.find((e) => e.episode === episode)?.title ?? "");

/**
 * Lists do not all count a long episode the same: one says it is one, another two, and
 * every number after it is off by one. Finds the episode by its name in the list that
 * addons and releases go by.
 *
 * @param shown the season as the app shows it
 * @param listed every season of the other list, in order
 */
export function inReleaseNumbers(
  shown: EpisodeTitle[],
  listed: Listed[],
  season: number,
  episode: number,
): Pick<EpisodeHint, "season" | "episode" | "absolute" | "titles" | "own"> {
  const asShown = {
    season,
    episode,
    absolute: absoluteOf(listed, season, episode),
    titles: shown,
    own: (n: number) => (shown.some((e) => e.episode === n) ? n : null),
  };
  const here = listed.filter((e) => e.season === season);
  const title = titleAt(shown, episode);
  if (here.length === 0 || !tells(title)) return asShown;

  let at: Listed | undefined;
  if (titleAt(here, episode) === title) at = here.find((e) => e.episode === episode);
  else {
    const same = (e: Listed) => bareTitle(e.title) === title;
    const hits = here.some(same) ? here.filter(same) : title.length >= 8 ? listed.filter(same) : [];
    if (hits.length === 0 || hits.some((e) => e.season !== hits[0].season)) return asShown;
    // The first half for the first, the second for the second.
    const part = shown.filter((e) => e.episode < episode && bareTitle(e.title) === title).length;
    at = hits[Math.min(part, hits.length - 1)];
  }
  if (!at) return asShown;
  const its = listed.filter((e) => e.season === at.season);
  return {
    season: at.season,
    episode: at.episode,
    absolute: absoluteOf(listed, at.season, at.episode),
    titles: its,
    own: (n) => {
      if (n === at.episode) return episode;
      const name = titleAt(its, n);
      if (at.season === season && titleAt(shown, n) === name && shown.some((e) => e.episode === n)) return n;
      if (!name) return null;
      const same = shown.filter((e) => bareTitle(e.title) === name);
      const part = its.filter((e) => e.episode < n && bareTitle(e.title) === name).length;
      return same[Math.min(part, same.length - 1)]?.episode ?? null;
    },
  };
}

const known = new Map<string, Promise<EpisodeHint | undefined>>();
const KEEP = 60;
const WAIT_MS = 1800;

const within = <T,>(work: Promise<T>, ms: number, late: T): Promise<T> =>
  Promise.race([work, new Promise<T>((done) => setTimeout(() => done(late), ms))]);

async function build(
  meta: Meta,
  episode: PlayEpisode,
  imdbId: string | null | undefined,
  tmdbKey: string | undefined,
): Promise<EpisodeHint | undefined> {
  const plain = plainHint(episode)!;
  const { season, episode: number } = plain;
  if (season == null || number == null) return plain;
  const show = episode.imdbId ?? (meta.id.startsWith("tt") ? meta.id : imdbId);
  const list = show?.startsWith("tt") ? ((await loadCinemetaEpisodes(show).catch(() => null)) ?? []) : [];
  const listed: Listed[] = list.map((e) => ({ season: e.season, episode: e.episode, title: e.name ?? "" }));

  if (isAnimeId(meta.id) || episode.kitsuStreamId != null) {
    if (plain.unsure) return plain;
    return { ...plain, absolute: absoluteOf(listed, season, number), titles: listed.filter((e) => e.season === season) };
  }
  const tv = /^tmdb:tv:(\d+)$/.exec(meta.id);
  const tvId = tv ? Number(tv[1]) : await tmdbNumbered(meta, list, episode, tmdbKey);
  let shown: EpisodeTitle[] = tvId != null ? await tmdbSeasonTitles(tmdbKey ?? "", tvId, season).catch(() => []) : [];
  if (shown.length === 0 && !tv) shown = listed.filter((e) => e.season === season);
  if (shown.length === 0) return { ...plain, absolute: absoluteOf(listed, season, number) };
  return { ...plain, ...inReleaseNumbers(shown, listed, season, number) };
}

/** What names the episode that is asked for: never throws, and never takes long. */
export function episodeHint(
  meta: Meta,
  episode: PlayEpisode | undefined,
  imdbId: string | null | undefined,
  tmdbKey: string | undefined,
): Promise<EpisodeHint | undefined> {
  if (!episode) return Promise.resolve(undefined);
  const key = [meta.id, imdbId ?? "", tmdbKey ? 1 : 0, episode.season, episode.episode, episode.imdbSeason, episode.imdbEpisode, episode.kitsuStreamId, episode.releaseName ?? episode.name].join("|");
  let work = known.get(key);
  if (!work) {
    work = build(meta, episode, imdbId, tmdbKey).catch(() => {
      known.delete(key);
      return plainHint(episode);
    });
    known.set(key, work);
    if (known.size > KEEP) known.delete(known.keys().next().value!);
  }
  return within(work, WAIT_MS, plainHint(episode));
}

/** The episode with the numbers that addons and releases know it by. */
export function releaseEpisode(episode: PlayEpisode | undefined, hint: EpisodeHint | undefined): PlayEpisode | undefined {
  if (!episode || !hint || hint.season == null || hint.episode == null || hint.unsure) return episode;
  if (episode.imdbSeason != null && episode.imdbEpisode != null) return episode;
  if (hint.season === episode.season && hint.episode === episode.episode) return episode;
  return { ...episode, imdbSeason: hint.season, imdbEpisode: hint.episode };
}

/** The episodes of a file, by the numbers the app shows: always the one that was asked for. */
export function shownEpisodes(episodes: number[] | undefined, hint: EpisodeHint | undefined, asked: number): number[] {
  const own = (episodes ?? []).map((n) => (hint?.own ? hint.own(n) : n)).filter((n): n is number => n != null);
  const all = [...new Set([...own, asked])].sort((a, b) => a - b);
  // Only a run that holds it: a number that jumps is of another list.
  const at = all.indexOf(asked);
  let from = at;
  let to = at;
  while (from > 0 && all[from - 1] === all[from] - 1) from--;
  while (to < all.length - 1 && all[to + 1] === all[to] + 1) to++;
  return all.slice(from, to + 1);
}
