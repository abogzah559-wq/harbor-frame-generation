import { useEffect, useRef, type RefObject } from "react";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { getPlaybackPosition } from "@/lib/player/playback-clock";
import { isLocalUrl } from "@/lib/player/local-url";

const WAKE_GAP_MS = 30_000;
const TICK_MS = 2_000;

export function useWakeReconnect(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  snap: PlayerSnapshot;
}) {
  const { bridgeRef, snap } = params;
  const snapRef = useRef(snap);
  snapRef.current = snap;

  useEffect(() => {
    let last = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const gap = now - last;
      last = now;
      if (gap < WAKE_GAP_MS) return;

      const snap = snapRef.current;
      // What plays now, not what the title came with: another source may have been picked.
      const source = snap.source;
      if (!source || isLocalUrl(source.url)) return;
      if (snap.status === "ended" || snap.status === "idle") return;
      if (snap.durationSec <= 0 && getPlaybackPosition() <= 0) return;
      const b = bridgeRef.current;
      if (!b) return;

      const pos = getPlaybackPosition();
      console.warn(`[player] system resumed after ${Math.round(gap / 1000)}s asleep — reconnecting stream`);
      void b.load({ ...source, startAtSec: pos > 1 ? pos : undefined });
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [bridgeRef]);
}
