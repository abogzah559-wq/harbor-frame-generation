import { useEffect, useRef, type RefObject } from "react";
import type { Meta } from "@/lib/cinemeta";
import { clearPlayback } from "@/lib/playback-history";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import {
  identityOf,
  isFileOfAnother,
  lastPlayedEpisode,
  rememberPlayedEpisode,
  type PlayedEpisode,
} from "@/lib/streams/episode-identity";
import { sourceBehind } from "@/lib/streams/played-source";
import { hashOf } from "@/lib/streams/same-release";
import { logEpisode } from "@/lib/streams/stream-episode";
import type { PlayEpisode, PlayerSrc } from "@/lib/view";

/** Sources that are tried on their own before the viewer is asked. */
const MAX_TRIES = 3;
/** How many were the wrong file for this episode. */
let turnedDown = { at: "", times: 0 };

type OpenPicker = (
  meta: Meta,
  episode?: PlayEpisode,
  opts?: { autoPlay?: boolean; goesOn?: boolean; attempt?: number },
) => void;

/**
 * Remembers which file an episode played in. When the next episode opens with the very
 * same file, and that file does not say it holds both, it is not that episode: the next
 * source is tried.
 */
export function useEpisodeGuard({
  bridgeRef,
  src,
  snap,
  guest,
  openPicker,
}: {
  bridgeRef: RefObject<PlayerBridge | null>;
  src: PlayerSrc;
  snap: PlayerSnapshot;
  /** In a room that somebody else leads. */
  guest: boolean;
  openPicker: OpenPicker;
}): void {
  const { episode, streamRef } = src;
  const metaId = src.meta.id;
  const at = episode && !metaId.startsWith("iptv:") ? `${metaId}|${episode.season}|${episode.episode}` : null;
  const beforeRef = useRef<{ at: string; played: PlayedEpisode | null } | null>(null);
  const turnedDownRef = useRef<string | null>(null);
  const { durationSec, fileBytes = null, source } = snap;

  useEffect(() => {
    if (!at || !episode || durationSec <= 0) return;
    if (beforeRef.current?.at !== at) beforeRef.current = { at, played: lastPlayedEpisode() };
    const before = beforeRef.current.played;
    const behind = sourceBehind(streamRef);
    const file = { ...identityOf(streamRef, behind?.url ?? src.url), bytes: fileBytes, durationSec };
    const here = { metaId, season: episode.season, episode: episode.episode };
    if (src.autoFired && !guest && !streamRef?.sure && isFileOfAnother(here, file, before)) {
      if (turnedDownRef.current === src.url) return;
      turnedDownRef.current = src.url;
      turnedDown = { at, times: turnedDown.at === at ? turnedDown.times + 1 : 1 };
      // The next in line: those before this one did not open.
      const attempt = (src.attempt ?? 0) + (src.passedOver ?? 0) + 1;
      logEpisode(
        { season: here.season, episode: here.episode },
        { addon: behind?.stream.addonName, infoHash: streamRef?.infoHash, fileIdx: streamRef?.fileIdx, name: streamRef?.fileName },
        `the file of S${before!.season}E${before!.episode}, turned down (${turnedDown.times} of ${MAX_TRIES})`,
      );
      clearPlayback(metaId, here.season, here.episode);
      rememberPlayedEpisode(before);
      bridgeRef.current?.destroy();
      bridgeRef.current = null;
      openPicker(src.meta, episode, turnedDown.times < MAX_TRIES ? { autoPlay: true, goesOn: true, attempt } : { autoPlay: false });
      return;
    }
    turnedDown = { at: "", times: 0 };
    rememberPlayedEpisode({
      ...here,
      covers: src.covers ?? [here.episode],
      file,
      ref: streamRef ?? null,
      hash: hashOf({ url: behind?.stream.url ?? behind?.url }),
      stream: behind?.stream ?? null,
      packFiles: behind?.packFiles,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, src.url, src.covers, streamRef, durationSec, fileBytes, source?.url]);
}
