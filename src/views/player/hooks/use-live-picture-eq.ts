import { useEffect, useRef, type RefObject } from "react";
import type { PlayerBridge } from "@/lib/player/bridge";
import { useSettings } from "@/lib/settings";
import { PICTURE_KEYS } from "@/views/settings/mpv-panel/dials";

/** mpv starts with the saved dials (mpv-tuning.ts), so only a dial moved during
 *  playback is sent: the user's own mpv.conf lines come after the saved ones
 *  and have to stay last. */
export function useLivePictureEq(bridgeRef: RefObject<PlayerBridge | null>, srcKey: string) {
  const { settings } = useSettings();
  const mpvTweaks = settings.mpvTweaks;
  const started = useRef(mpvTweaks ?? {});
  const moved = useRef(new Set<string>());
  useEffect(() => {
    const bridge = bridgeRef.current;
    if (!bridge) return;
    const tweaks = mpvTweaks ?? {};
    for (const key of PICTURE_KEYS) {
      if ((tweaks[key] ?? "") !== (started.current[key] ?? "")) moved.current.add(key);
      if (!moved.current.has(key)) continue;
      const value = parseFloat(tweaks[key] ?? "");
      bridge.setVideoEq(key, Number.isFinite(value) ? value : 0);
    }
  }, [mpvTweaks, srcKey, bridgeRef]);
}
