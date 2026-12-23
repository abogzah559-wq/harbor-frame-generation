import { useEffect, useRef } from "react";
import { isLinuxDesktop, isMacDesktop } from "@/lib/platform";
import { applyMotionInterp } from "@/lib/player/motion-interp";
import { applyRtxHdr } from "@/lib/player/rtx-hdr";
import { applySharpen } from "@/lib/player/sharpen";
import { applySubStyle } from "@/lib/player/sub-style";
import type { useSettings } from "@/lib/settings";
import { boostRules } from "@/lib/boost";
import { svpActive } from "@/views/settings/conflicts";

export function useSubStyleApply(params: {
  engine: "html5" | "mpv";
  settings: ReturnType<typeof useSettings>["settings"];
  assNativeActive: boolean;
  imageNativeActive: boolean;
  bridgeReady: boolean;
  mediaReady: boolean;
  bridgeKey: string | number;
}) {
  const { engine, settings, assNativeActive, imageNativeActive, bridgeReady, mediaReady, bridgeKey } =
    params;

  useEffect(() => {
    if (engine !== "mpv") return;
    if (!bridgeReady) return;
    if (!mediaReady) return;
    void applySubStyle(settings, { assNativeActive, imageNativeActive });
  }, [
    engine,
    bridgeReady,
    mediaReady,
    bridgeKey,
    assNativeActive,
    imageNativeActive,
    settings.subFontSize,
    settings.subFontColor,
    settings.subBorderColor,
    settings.subBorderSize,
    settings.subMarginY,
    settings.subAlignX,
    settings.subAssOverride,
    settings.subStyle,
    settings.subFontFamily,
    settings.subLineSpacing,
    settings.subOpacity,
    settings.subBoxOpacity,
    settings.subBoxColor,
    settings.subBold,
  ]);

  const sharpen = parseFloat(settings.mpvTweaks?.sharpen ?? "") || 0;
  useEffect(() => {
    if (engine !== "mpv" || !bridgeReady || !mediaReady) return;
    void applySharpen(sharpen);
  }, [engine, bridgeReady, mediaReady, bridgeKey, sharpen]);

  /** What this mpv was given. A new one starts with both off, so turning off
   *  what was never on would only undo lines of the user's own mpv.conf. */
  const given = useRef<{ bridge: string | number; motion: boolean; rtx: boolean } | null>(null);
  useEffect(() => {
    if (engine !== "mpv") return;
    if ((isMacDesktop() || isLinuxDesktop()) && settings.playerMpvEmbed) return;
    // Before the media is open there is no mpv to tell.
    if (!bridgeReady || !mediaReady) return;
    const svp = svpActive(settings);
    const motion = settings.playerMotionInterp && !svp;
    const rtx = settings.playerRtxHdr && !svp;
    const before = given.current?.bridge === bridgeKey ? given.current : null;
    given.current = { bridge: bridgeKey, motion, rtx };
    const boost = boostRules();
    if ((motion || before?.motion) && !boost.timing) void applyMotionInterp(motion);
    if ((rtx || before?.rtx) && !boost.filters) void applyRtxHdr(rtx);
  }, [
    engine,
    bridgeReady,
    mediaReady,
    bridgeKey,
    settings.playerMpvEmbed,
    settings.playerMotionInterp,
    settings.playerRtxHdr,
    settings.playerSvp,
    settings.svpVpyPath,
  ]);
}
