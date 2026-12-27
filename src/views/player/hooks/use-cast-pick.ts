import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  guessContentType,
  type CastDeviceInfo,
  type CastSubInfo,
  type CastSubStyle,
} from "@/lib/cast";
import { useDebridClients } from "@/lib/debrid/registry";
import type { PlayerBridge, PlayerSnapshot, TrackInfo } from "@/lib/player/bridge";
import { getPlaybackPosition } from "@/lib/player/playback-clock";
import { outlineSize } from "@/lib/player/sub-style";
import type { Settings } from "@/lib/settings";
import { finishArabicFile } from "@/lib/subtitles/ai/state";
import type { PlayerSrc } from "@/lib/view";
import { resolveCompatibleCastUrl } from "../cast-resolve";
import type { useCastSession } from "./use-cast-session";
import { t as tr } from "@/lib/i18n";

type CastSession = ReturnType<typeof useCastSession>;

const UNIVERSAL_SAFE_PROFILE = {
  max_height: 1080 as const,
  force_h264: true,
  force_aac: true,
  force_stereo: true,
  max_video_kbps: 5000,
};

function subFormatFromTrack(track: TrackInfo): CastSubInfo["format"] {
  const codec = (track.codec ?? "").toLowerCase();
  const source = `${codec} ${(track.externalFilename ?? "").toLowerCase()}`;
  if (source.includes("ass") || source.includes("ssa")) return "ass";
  if (source.includes("vtt") || source.includes("webvtt")) return "vtt";
  return "srt";
}

function buildCastSub(tracks: TrackInfo[]): CastSubInfo | null {
  const selected = tracks.find((t) => t.selected);
  if (!selected) return null;
  if (selected.external) {
    if (!selected.externalFilename) return null;
    return {
      kind: "external",
      url: selected.externalFilename,
      format: subFormatFromTrack(selected),
      off: false,
    };
  }
  const embeddedIndex = tracks.filter((t) => !t.external).indexOf(selected);
  if (embeddedIndex < 0) return null;
  return { kind: "embedded", src_index: embeddedIndex, off: false };
}

function buildCastSubStyle(s: Settings): CastSubStyle {
  return {
    font_size: s.subFontSize,
    font_color: s.subFontColor,
    border_color: s.subBorderColor,
    border_size: outlineSize(s),
    margin_y: s.subMarginY,
    align_x: s.subAlignX,
  };
}

export function useCastPick(params: {
  src: PlayerSrc;
  debrids: ReturnType<typeof useDebridClients>;
  snapRef: RefObject<PlayerSnapshot>;
  bridgeRef: RefObject<PlayerBridge | null>;
  settings: Settings;
  burnSubsOnTv: boolean;
  closeCastMenu: () => void;
  pickCastDevice: CastSession["pickCastDevice"];
  setCastErrorInfo: CastSession["setCastErrorInfo"];
}) {
  const { src, debrids, snapRef, bridgeRef, settings, burnSubsOnTv, closeCastMenu, pickCastDevice, setCastErrorInfo } =
    params;
  const [castIncompatError, setCastIncompatError] = useState<string | null>(null);
  const [castTranscoding, setCastTranscoding] = useState(false);
  /** Finding a stream it can play and finishing the subtitle can take a while. */
  const [castPreparing, setCastPreparing] = useState<CastDeviceInfo | null>(null);
  const runRef = useRef(0);
  const cancelCastPreparing = useCallback(() => {
    runRef.current++;
    setCastPreparing(null);
  }, []);
  // Also when the player is closed or goes on to something else.
  useEffect(() => cancelCastPreparing, [src.url, src.episode?.season, src.episode?.episode, cancelCastPreparing]);

  useEffect(() => {
    if (!castIncompatError) return;
    const t = window.setTimeout(() => setCastIncompatError(null), 8000);
    return () => window.clearTimeout(t);
  }, [castIncompatError]);

  const onPickDevice = useCallback(
    async (device: CastDeviceInfo) => {
      cancelCastPreparing();
      const run = runRef.current;
      const cancelled = () => runRef.current !== run;
      if (device.audio_only) {
        setCastIncompatError(
          tr("{device} only plays audio. Pick a TV, a Chromecast or another device with a screen to play video.", { device: device.name }),
        );
        closeCastMenu();
        return;
      }
      closeCastMenu();
      setCastPreparing(device);
      const { videoWidth: width, videoHeight: height } = snapRef.current;
      const resolved = await resolveCompatibleCastUrl(src, device, debrids, { width, height }, settings.castAlwaysTranscode, settings.tmdbKey).catch((e) => {
        console.warn("[cast] preparing failed", e);
        return null;
      });
      if (cancelled()) return;
      if (!resolved) {
        setCastPreparing(null);
        setCastIncompatError(tr("Casting didn't work. Try again."));
        return;
      }
      if (resolved.kind === "incompatible") {
        const hint =
          resolved.candidatesChecked === 0
            ? tr("{device} can't play this stream ({reasons}). Click “Pick another” first to load alternatives, then try casting again.", { device: tr(resolved.caps.label), reasons: resolved.reasons.join("، ") })
            : tr("{device} can't play this stream ({reasons}), and none of the other {n} sources suit it.", { device: tr(resolved.caps.label), reasons: resolved.reasons.join("، "), n: resolved.candidatesChecked });
        setCastPreparing(null);
        setCastIncompatError(hint);
        return;
      }
      if (resolved.kind === "needs-ffmpeg") {
        const installCmd = navigator.userAgent.includes("Mac")
          ? "brew install ffmpeg"
          : navigator.userAgent.includes("Linux")
            ? "sudo apt install ffmpeg"
            : "winget install Gyan.FFmpeg";
        setCastErrorInfo({
          title: tr("Install ffmpeg"),
          message: tr("{device} can't play this stream as it is ({reasons}). Harbor uses ffmpeg to convert it into a format your TV understands.", { device: tr(resolved.caps.label), reasons: resolved.reasons.join("، ") }),
          steps: [
            tr("Open a terminal and run: {command}", { command: installCmd }),
            tr("Restart Harbor after the install completes."),
            tr("Open the cast menu and try this device again."),
          ],
          deviceName: device.name,
        });
        setCastPreparing(null);
        return;
      }
      if (resolved.kind === "swapped") {
        console.info(
          `[cast] swapped stream for ${resolved.caps.label}: ${resolved.reasons.join(", ")} -> ${resolved.alt.parsedTitle ?? resolved.alt.title ?? "alt"}`,
        );
      }
      if (resolved.kind === "transcode") {
        console.info(
          `[cast] transcoding for ${resolved.caps.label}: ${resolved.reasons.join(", ")}`,
        );
      }
      const isLiveIptv = src.meta.id?.startsWith("iptv:") ?? false;
      if (burnSubsOnTv) await finishArabicFile(20_000);
      if (cancelled()) return;
      setCastPreparing(null);
      const burnSub = burnSubsOnTv ? buildCastSub(snapRef.current.subtitleTracks) : null;
      const forceTranscode = resolved.kind === "transcode" || isLiveIptv || burnSub != null;
      const profile = forceTranscode ? UNIVERSAL_SAFE_PROFILE : undefined;
      setCastTranscoding(forceTranscode);
      await pickCastDevice(
        device,
        {
          url: resolved.url,
          title: src.title,
          poster: src.meta.poster ?? undefined,
          contentType: forceTranscode
            ? "application/x-mpegURL"
            : guessContentType(resolved.url, src.streamRef?.title ?? src.title),
          startTimeSec: isLiveIptv ? 0 : getPlaybackPosition(),
          headers: isLiveIptv
            ? { "user-agent": "VLC/3.0.20 LibVLC/3.0.20" }
            : undefined,
          transcode: forceTranscode,
          profile,
          subtitle: burnSub,
          subStyle: burnSub ? buildCastSubStyle(settings) : null,
        },
        () => bridgeRef.current?.pause(),
      );
    },
    [src, debrids, snapRef, bridgeRef, settings, burnSubsOnTv, closeCastMenu, pickCastDevice, setCastErrorInfo, cancelCastPreparing],
  );

  return { castIncompatError, setCastIncompatError, castTranscoding, setCastTranscoding, castPreparing, cancelCastPreparing, onPickDevice };
}
