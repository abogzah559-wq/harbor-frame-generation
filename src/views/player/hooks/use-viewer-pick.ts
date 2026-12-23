import { useEffect, useRef, type RefObject } from "react";
import type { PlayerBridge, PlayerSnapshot, PlayerSource, TrackInfo } from "@/lib/player/bridge";
import { LIST_SETTLED_MS } from "@/lib/subtitles/ai/session";
import { onSubsSignal } from "@/lib/subtitles/ai/state";
import { isOurTrack } from "@/lib/subtitles/ai/tracks";
import { isAutoSynced } from "./use-auto-sync";
import { isSyncPreview } from "./use-text-sync";

type Pick = {
  title: string;
  /** The file it was made in, or brought back to. */
  file: PlayerSource | null;
  /** Null for no subtitle, and for the Arabic translation, which comes back by itself. */
  track: TrackInfo | null;
};

const addressOf = (t: TrackInfo) => t.url ?? t.externalFilename;

/** Not chosen by the viewer: made by the sync tools while they work. */
const isInterim = (path: string | undefined) => isAutoSynced(path) || isSyncPreview(path);

/**
 * The subtitle the viewer chose for this title. Nothing else is selected after
 * that, and it is brought back when the player opens the file again.
 */
export function useViewerPick(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  title: string;
  loaded: PlayerSource | null;
  snap: PlayerSnapshot;
}) {
  const { bridgeRef, title, loaded, snap } = params;
  const now = useRef({ title, loaded, tracks: snap.subtitleTracks });
  now.current = { title, loaded, tracks: snap.subtitleTracks };
  const pickRef = useRef<Pick | null>(null);
  const listedRef = useRef<{ file: PlayerSource; since: number; ids: Set<string> } | null>(null);

  useEffect(
    () =>
      onSubsSignal((s) => {
        if (s.type === "searched") return;
        const { title, loaded, tracks } = now.current;
        const own = s.type === "picked" && !s.off && !s.ours;
        const track = own ? (tracks.find((t) => t.id === s.id) ?? tracks.find((t) => t.selected && !isOurTrack(t)) ?? null) : null;
        pickRef.current = { title, file: loaded, track };
      }),
    [],
  );

  useEffect(() => {
    if (pickRef.current && pickRef.current.title !== title) pickRef.current = null;
    const open = snap.durationSec > 0 || snap.audioTracks.length > 0 || snap.subtitleTracks.length > 0;
    if (!loaded || !open) return;
    const tracks = snap.subtitleTracks;
    const pick = pickRef.current;
    if (pick && pick.file !== loaded) {
      pick.file = loaded;
      const { track } = pick;
      if (track?.external) {
        const add = (from: string | undefined) => !!from && bridgeRef.current?.addSubtitle(from, track.lang, track.title, true);
        // The copy on this PC is still there when the site refuses.
        void Promise.resolve(add(addressOf(track))).then((ok) => ok || (now.current.loaded === loaded && add(track.externalFilename)));
      } else if (track) {
        const same = tracks.filter((t) => !t.external && t.lang === track.lang && t.title === track.title && t.codec === track.codec);
        const again = same.find((t) => t.id === track.id) ?? same[0];
        if (again) bridgeRef.current?.setSubtitleTrack(again.id);
        else pickRef.current = null; // another source without it
      }
    }
    // A file the viewer adds is selected as it arrives, before anything is said about it.
    const listed = listedRef.current?.file === loaded ? listedRef.current : { file: loaded, since: Date.now(), ids: null };
    const selected = tracks.find((t) => t.selected);
    const arrived = listed.ids && Date.now() - listed.since > LIST_SETTLED_MS && selected?.external && !listed.ids.has(selected.id);
    if (selected && arrived && !isOurTrack(selected) && !isInterim(addressOf(selected))) pickRef.current = { title, file: loaded, track: selected };
    listedRef.current = { file: loaded, since: listed.since, ids: new Set([...(listed.ids ?? []), ...tracks.map((t) => t.id)]) };
  }, [title, loaded, snap.subtitleTracks, snap.audioTracks.length, snap.durationSec, bridgeRef]);

  return {
    made: () => pickRef.current?.title === now.current.title,
    track: () => (pickRef.current?.title === now.current.title ? pickRef.current.track : null),
    /** It is loaded with the pick itself. */
    brings: (url: string) => pickRef.current?.track?.external === true && addressOf(pickRef.current.track) === url,
  };
}
