import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayInvite } from "@/lib/together/protocol";
import type { PlayerSrc, PlayEpisode } from "@/lib/view";
import type { Meta } from "@/lib/cinemeta";
import type { Settings } from "@/lib/settings";
import type { DebridStore } from "@/lib/debrid/types";
import { fetchAdjacentEpisodes } from "@/lib/series-episodes";
import { findLocalEpisode, localShowEpisodes } from "@/lib/local-library";
import { isLocalUrl } from "@/lib/player/local-url";
import { localPlayerSrc } from "@/views/library/local-tab/show-group";

type OpenPicker = (
  meta: Meta,
  episode?: PlayEpisode,
  opts?: { autoPlay?: boolean; goesOn?: boolean; attempt?: number },
) => void;

type Adjacent = { prev: PlayEpisode | null; next: PlayEpisode | null };
const NONE: Adjacent = { prev: null, next: null };
/** A second press on "next" is not a wish for the one after it. */
const ONE_PRESS_MS = 1500;

const holds = (
  cur: { season: number; episode: number; covers?: number[] },
  season: number | null | undefined,
  episode: number | null | undefined,
) => season === cur.season && episode != null && (episode === cur.episode || !!cur.covers?.includes(episode));

export function useEpisodeNavigation(params: {
  src: PlayerSrc;
  /** The episodes in the file that plays: the next one comes after all of them. */
  covers?: number[];
  settings: Settings;
  debrids: DebridStore[];
  authKey: string | null;
  inRoom: boolean;
  isHost: boolean;
  sendInvite: (invite: PlayInvite) => void;
  claimHost: (fresh: boolean) => void;
  replacePlayerSrc: (src: PlayerSrc) => void;
  openPicker: OpenPicker;
}) {
  const { src, covers, settings, inRoom, isHost, openPicker, replacePlayerSrc } = params;

  const covered = covers?.join() ?? "";
  const at = `${src.meta.id}|${src.episode?.season ?? ""}|${src.episode?.episode ?? ""}|${covered}`;
  // Under the episode they belong to: those of the one before are not shown for a moment.
  const [found, setFound] = useState<{ at: string; adjacent: Adjacent }>({ at: "", adjacent: NONE });
  const adjacent = found.at === at ? found.adjacent : NONE;

  const localShowKey = isLocalUrl(src.url)
    ? {
        imdbId: src.imdbId ?? (src.meta.id.startsWith("tt") ? src.meta.id : null),
        title: src.meta.name,
      }
    : null;

  useEffect(() => {
    if (src.meta.type !== "series" || !src.episode) {
      return;
    }
    const setAdjacent = (adjacent: Adjacent) => setFound({ at, adjacent });
    let cancelled = false;
    const { season, episode, name, releaseName } = src.episode;
    const cur = { season, episode, name, releaseName, covers };
    fetchAdjacentEpisodes(src.meta, cur, {
      tmdbKey: settings.tmdbKey,
      kitsuStreamId: src.episode.kitsuStreamId,
    }).then((r) => {
      if (cancelled) return;
      if (localShowKey) {
        const eps = localShowEpisodes(localShowKey);
        const i = eps.findIndex((e) => e.season === cur.season && e.episode === cur.episode);
        const localPrev = i > 0 ? eps[i - 1] : null;
        const localNext = i >= 0 ? (eps.slice(i + 1).find((e) => !holds(cur, e.season, e.episode)) ?? null) : null;
        setAdjacent({
          prev:
            r.prev ??
            (localPrev ? { season: localPrev.season as number, episode: localPrev.episode as number } : null),
          next:
            r.next ??
            (localNext ? { season: localNext.season as number, episode: localNext.episode as number } : null),
        });
        return;
      }
      setAdjacent(r);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, src.meta.type, src.episode, src.url, settings.tmdbKey]);

  const pressedRef = useRef<{ src: PlayerSrc; at: number } | null>(null);

  const goToEpisode = useCallback(
    (ep: PlayEpisode | null) => {
      if (!ep) return;
      if (inRoom && !isHost) return;
      // The one that plays is never its own next.
      if (src.episode && (ep.meta?.id ?? src.meta.id) === src.meta.id && holds({ ...src.episode, covers }, ep.season, ep.episode)) return;
      const now = Date.now();
      if (pressedRef.current?.src === src && now - pressedRef.current.at < ONE_PRESS_MS) return;
      pressedRef.current = { src, at: now };
      if (localShowKey && !ep.meta) {
        const local = findLocalEpisode(localShowKey, ep.season, ep.episode);
        if (local) {
          replacePlayerSrc(localPlayerSrc(local));
          return;
        }
      }
      const { meta = src.meta, ...episode } = ep;
      openPicker(meta, episode, { autoPlay: true, goesOn: true });
    },
    [openPicker, replacePlayerSrc, src, covers, inRoom, isHost],
  );

  return { adjacent, swappingEp: false, goToEpisode };
}
