import { useEffect, useRef, type RefObject } from "react";
import type { PlayerBridge, PlayerSnapshot, PlayerSource, TrackInfo } from "@/lib/player/bridge";
import { onSubsSignal } from "@/lib/subtitles/ai/state";

type Pick = {
  title: string;
  /** "Back to automatic" was pressed: subtitles are wanted, whichever fits. */
  automatic?: boolean;
  /** The file it was made in, or brought back to. */
  file: PlayerSource | null;
  /** Null for no subtitle, and for the Arabic translation, which comes back by itself. */
  track: Partial<TrackInfo> | null;
};

const addressOf = (t: Partial<TrackInfo>) => t.url ?? t.externalFilename;

/** The track in the player's list; one that was just added may not be there yet.
 *  An added file gets another number each time the player opens the film. */
function listed(tracks: TrackInfo[], t: Partial<TrackInfo>): Partial<TrackInfo> {
  const address = addressOf(t);
  return tracks.find((x) => (t.external ? !!address && (x.url === address || x.externalFilename === address) : x.id === t.id)) ?? t;
}

/**
 * The subtitle the viewer pressed for this title. Nothing else is selected after
 * that, and it is brought back when the player opens the file again.
 */
export function useViewerPick(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  title: string;
  loaded: PlayerSource | null;
  snap: PlayerSnapshot;
  /** "Back to automatic" was pressed. */
  onAutomatic: () => void;
}) {
  const { bridgeRef, title, loaded, snap, onAutomatic } = params;
  const now = useRef({ title, loaded, tracks: snap.subtitleTracks, onAutomatic });
  now.current = { title, loaded, tracks: snap.subtitleTracks, onAutomatic };
  const pickRef = useRef<Pick | null>(null);

  useEffect(
    () =>
      onSubsSignal((s) => {
        const { title, loaded, tracks, onAutomatic } = now.current;
        if (s.type === "automatic") {
          pickRef.current = { title, file: loaded, track: null, automatic: true };
          onAutomatic();
        } else if (s.type === "translate" || s.type === "picked") {
          const own = s.type === "picked" && !s.off && !s.ours;
          pickRef.current = { title, file: loaded, track: own ? listed(tracks, s.track ?? {}) : null };
        }
      }),
    [],
  );

  useEffect(() => {
    if (pickRef.current && pickRef.current.title !== title) pickRef.current = null;
    const open = snap.durationSec > 0 || snap.audioTracks.length > 0 || snap.subtitleTracks.length > 0;
    const pick = pickRef.current;
    if (!loaded || !open || !pick?.track) return;
    const tracks = snap.subtitleTracks;
    if (pick.file === loaded) {
      if (!pick.track.kind) pick.track = listed(tracks, pick.track);
      return;
    }
    pick.file = loaded;
    const { track } = pick;
    if (track.external) {
      const add = (from: string | undefined) => !!from && bridgeRef.current?.addSubtitle(from, track.lang, track.title, true);
      // The copy on this PC is still there when the site refuses.
      void Promise.resolve(add(addressOf(track))).then((ok) => ok || (now.current.loaded === loaded && add(track.externalFilename)));
    } else {
      const same = tracks.filter((t) => !t.external && t.lang === track.lang && t.title === track.title && t.codec === track.codec);
      const again = same.find((t) => t.id === track.id) ?? same[0];
      if (again) bridgeRef.current?.setSubtitleTrack(again.id);
      else pickRef.current = null; // another source without it
    }
  }, [title, loaded, snap.subtitleTracks, snap.audioTracks.length, snap.durationSec, bridgeRef]);

  const current = () => (pickRef.current?.title === now.current.title ? pickRef.current : null);
  return {
    /** Anything was pressed for this title. */
    pressed: () => current() !== null,
    /** What is shown was pressed, or follows from it. */
    made: () => current() !== null && !current()?.automatic,
    track: () => current()?.track ?? null,
    /** It is loaded with the pick itself. */
    brings: (url: string) => pickRef.current?.track?.external === true && addressOf(pickRef.current.track) === url,
  };
}
