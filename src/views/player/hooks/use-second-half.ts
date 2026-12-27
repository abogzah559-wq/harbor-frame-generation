import { useEffect, useRef, useState, type RefObject } from "react";
import { episodeNumber } from "@/lib/i18n/format";
import { useT } from "@/lib/i18n";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { getPlaybackPosition } from "@/lib/player/playback-clock";
import { startInDouble } from "@/lib/streams/double-episode";
import type { PlayerSrc } from "@/lib/view";
import { useLoadedSource } from "./use-loaded-source";

const NOTE_MS = 4000;

/** The second of two episodes in one file starts at its chapter. Returns the note about it. */
export function useSecondHalf({
  bridgeRef,
  src,
  snap,
  guest,
}: {
  bridgeRef: RefObject<PlayerBridge | null>;
  src: PlayerSrc;
  snap: PlayerSnapshot;
  /** In a room that somebody else leads. */
  guest: boolean;
}): string | null {
  const t = useT();
  const { episode, covers } = src;
  const key = episode && (covers?.length ?? 0) > 1 ? `${src.url}|${episode.season}|${episode.episode}` : null;
  const doneRef = useRef<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const firstRef = useRef(key);
  const opened = useLoadedSource(`${src.url}|${episode?.season}|${episode?.episode}`, snap.source);

  useEffect(() => {
    if (!key || !episode || guest || doneRef.current === key) return;
    // When another episode takes over, the player still has the file before for a moment, and
    // opens it again where it is the same one.
    if (snap.source && !opened && (snap.source.url !== src.url || firstRef.current !== key)) return;
    if (snap.status !== "playing" && snap.status !== "paused") return;
    if (snap.durationSec <= 0 || snap.chapters.length === 0) return;
    doneRef.current = key;
    const start = startInDouble(episode.episode, covers, snap.chapters, snap.durationSec);
    // A place in the second half that is gone on from is kept.
    if (start == null || Math.max(getPlaybackPosition(), snap.source?.startAtSec ?? 0) >= start - 60) return;
    bridgeRef.current?.seek(start);
    setNote(t("Episode {n} starts here", { n: episodeNumber(episode) }));
  }, [key, src.url, episode, covers, guest, snap.status, snap.durationSec, snap.chapters, snap.source, opened, bridgeRef, t]);

  useEffect(() => {
    if (!note) return;
    const id = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(id);
  }, [note]);

  return note;
}
