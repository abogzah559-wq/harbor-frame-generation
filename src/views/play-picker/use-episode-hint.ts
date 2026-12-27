import { useEffect, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { EpisodeHint } from "@/lib/streams/episode-file";
import { episodeHint, plainHint } from "@/lib/streams/episode-hint";
import type { PlayEpisode } from "@/lib/view";

/** How long the search for sources waits to know which episode the number means. */
const HOLD_MS = 900;

/** `ready`: the numbers are those that addons and releases go by, or it took too long. */
export function useEpisodeHint(
  meta: Meta,
  episode: PlayEpisode | undefined,
  imdbId: string | null,
  tmdbKey: string | undefined,
): { hint: EpisodeHint | undefined; ready: boolean } {
  const key = [meta.id, imdbId ?? "", episode?.season, episode?.episode].join("|");
  const [state, setState] = useState<{ key: string; hint: EpisodeHint | undefined }>();
  useEffect(() => {
    if (!episode) return;
    let alive = true;
    const late = window.setTimeout(() => alive && setState((s) => (s?.key === key ? s : { key, hint: plainHint(episode, meta.id) })), HOLD_MS);
    void episodeHint(meta, episode, imdbId, tmdbKey).then((hint) => {
      window.clearTimeout(late);
      if (alive) setState({ key, hint });
    });
    return () => {
      alive = false;
      window.clearTimeout(late);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tmdbKey]);
  if (!episode) return { hint: undefined, ready: true };
  return state?.key === key ? { hint: state.hint, ready: true } : { hint: plainHint(episode, meta.id), ready: false };
}
