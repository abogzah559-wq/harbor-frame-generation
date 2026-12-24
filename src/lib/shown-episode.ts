import { isAnimeId } from "@/lib/anime-id";
import { useEffect, useMemo, useState } from "react";
import type { Meta } from "./cinemeta";
import { fetchEpisodeList, fetchSeasonEpisodes } from "./series-episodes";
import { useSettings } from "./settings";
import type { PlayEpisode } from "./view";

/** The episode to name on a page. A film has none, although an anime film is
 *  played as "episode 1" of itself. */
export function namedEpisode(meta: Meta, episode: PlayEpisode | null | undefined): PlayEpisode | undefined {
  return meta.type === "movie" ? undefined : (episode ?? undefined);
}

const plain = (text: string | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

/** The episode's own story. Some addons give every episode the story of the
 *  whole series, which says nothing about this one. */
export function ownStory(meta: Meta, episode: PlayEpisode): string {
  const story = plain(episode.overview);
  return story === plain(meta.description) ? "" : (episode.overview ?? "").trim();
}

async function lookUp(meta: Meta, episode: PlayEpisode, tmdbKey: string): Promise<PlayEpisode | undefined> {
  if (isAnimeId(meta.id)) {
    const list = await fetchEpisodeList(meta, { tmdbKey });
    return (
      list.find((e) => !!e.kitsuStreamId && e.kitsuStreamId === episode.kitsuStreamId) ??
      list.find((e) => e.season === episode.season && e.episode === episode.episode)
    );
  }
  const list = await fetchSeasonEpisodes(meta, episode.season, { tmdbKey });
  return list.find((e) => e.episode === episode.episode);
}

/** The episode with its name, story and picture. Not every place that opens one
 *  knows them: what is missing is looked up. `pending`: it is on its way. */
export function useWholeEpisode(meta: Meta, given: PlayEpisode | undefined): { episode?: PlayEpisode; pending: boolean } {
  const { tmdbKey } = useSettings().settings;
  const complete = !given || (!!given.name && !!given.still && !!ownStory(meta, given));
  const key = given ? `${meta.id} ${given.kitsuStreamId ?? ""} ${given.season}:${given.episode}` : "";
  const [found, setFound] = useState<{ key: string; episode?: PlayEpisode } | null>(null);
  useEffect(() => {
    if (complete || !given) return;
    let open = true;
    lookUp(meta, given, tmdbKey)
      .catch(() => undefined)
      .then((episode) => open && setFound({ key, episode }));
    return () => {
      open = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, complete, tmdbKey]);
  const more = found?.key === key ? found.episode : undefined;
  const episode = useMemo(() => {
    if (!given) return undefined;
    return {
      ...given,
      name: given.name || more?.name,
      still: given.still || more?.still,
      overview: ownStory(meta, given) || (more && ownStory(meta, more)) || undefined,
    };
  }, [meta, given, more]);
  return { episode, pending: !complete && found?.key !== key };
}
