import { useCallback, useEffect, useRef, type RefObject } from "react";
import { useAuth } from "@/lib/auth";
import { downloadText } from "@/lib/download-text";
import { getCuesAnySource } from "@/lib/subtitles/extract";
import { toSrt } from "@/lib/subtitles/serialize";
import { useArabicOwnsScreen } from "@/lib/subtitles/ai/live";
import { finishArabicFile } from "@/lib/subtitles/ai/state";
import { isWindowsDesktop } from "@/lib/platform";
import { isAssTrack, isImageSubTrack } from "@/lib/player/sub-format";
import { clearImportedSubs } from "@/lib/player/imported-subs";
import { readPlayerVolume } from "@/lib/player-volume";
import { setPlayerActions } from "@/lib/player-actions";
import type { PlayerBridge, PlayerSnapshot, PlayerSource } from "@/lib/player/bridge";
import { useSettings } from "@/lib/settings";
import { isLocalEngineUrl } from "@/lib/stremio-server";
import { useSimklScrobble } from "@/lib/simkl/scrobble-hook";
import { useTraktScrobble } from "@/lib/trakt/scrobble-hook";
import { cancelTorrentRemoval, scheduleTorrentRemoval, torrentEngineRemove } from "@/lib/torrent/local-engine";
import type { PlayerSrc } from "@/lib/view";
import { useExitSnapshot } from "./use-exit-snapshot";
import { usePowerInhibit } from "./use-power-inhibit";
import { useResumeAutosave } from "./use-resume-autosave";
import { useStremioSync } from "./use-stremio-sync";
import { useSubDrop } from "./use-sub-drop";
import { useSubStyleApply } from "./use-sub-style-apply";
import { useTrackAutoload } from "./use-track-autoload";
import { useAutoSync } from "./use-auto-sync";
import { useAudioOutput } from "./use-audio-output";
import { useVideoDownload } from "./use-video-download";
import { useWebviewMemory } from "./use-webview-memory";
import { playedEpisodeLabel } from "@/lib/i18n/format";

const HDR_NATIVE_GAMMAS = new Set(["pq", "hlg"]);

export function usePlayerMedia(params: {
  src: PlayerSrc;
  /** `src`, or the source picked in its place while it played. */
  current: PlayerSrc;
  title: string;
  loaded: PlayerSource | null;
  snap: PlayerSnapshot;
  engine: "html5" | "mpv";
  settings: ReturnType<typeof useSettings>["settings"];
  authKey: ReturnType<typeof useAuth>["authKey"];
  bridgeRef: RefObject<PlayerBridge | null>;
  bridgeReady: boolean;
  bridgeKey: string | number;
  videoMountRef: RefObject<HTMLDivElement | null>;
  toggleFullscreen: () => void;
  castActiveRef: RefObject<boolean>;
  season: number | undefined;
  episode: number | undefined;
}) {
  const {
    src,
    current,
    title,
    loaded,
    snap,
    engine,
    settings,
    authKey,
    bridgeRef,
    bridgeReady,
    bridgeKey,
    videoMountRef,
    toggleFullscreen,
    castActiveRef,
    season,
    episode,
  } = params;

  useWebviewMemory(engine === "mpv");
  const progressRef = useRef(0);
  useEffect(() => {
    progressRef.current = snap.durationSec > 0 ? snap.positionSec / snap.durationSec : 0;
  }, [snap.positionSec, snap.durationSec]);

  const prevEngineHashRef = useRef<string | null>(null);
  useEffect(() => {
    const hash = isLocalEngineUrl(current.url) ? current.streamRef?.infoHash ?? null : null;
    const prev = prevEngineHashRef.current;
    const purge = () =>
      settings.streamCacheRetentionHours === 0 ||
      (settings.deleteWatchedDownloads && progressRef.current >= 0.9);
    if (prev && prev !== hash) {
      cancelTorrentRemoval(prev);
      void torrentEngineRemove(prev, purge());
    }
    if (hash) cancelTorrentRemoval(hash);
    prevEngineHashRef.current = hash;
    return () => {
      if (hash) scheduleTorrentRemoval(hash, purge());
    };
  }, [current.url, current.streamRef?.infoHash]);

  const volumeRestoredRef = useRef(false);
  useEffect(() => {
    if (!bridgeReady) {
      volumeRestoredRef.current = false;
      return;
    }
    if (volumeRestoredRef.current) return;
    if (snap.status !== "playing" && snap.status !== "paused") return;
    const b = bridgeRef.current;
    if (!b) return;
    const saved = readPlayerVolume();
    b.setVolume(saved.volume);
    b.setMuted(saved.muted);
    volumeRestoredRef.current = true;
  }, [bridgeReady, bridgeKey, snap.status]);

  const { resolvedImdbId, resolvedImdbVerified, resolutionSettled } = useTrackAutoload({
    bridgeRef,
    src: current,
    title,
    loaded,
    snap,
    engine,
    settings,
    authKey,
  });

  const audioNotice = useAudioOutput({ bridgeRef, bridgeReady, src, snap, engine, settings });

  useAutoSync({ bridgeRef, loaded, snap, engine, settings });

  const subEmbed = engine === "mpv" && settings.playerMpvEmbed;
  const hdrNativeSurface =
    engine === "mpv" &&
    isWindowsDesktop() &&
    !settings.playerHdrToSdr &&
    HDR_NATIVE_GAMMAS.has(snap.hdrGamma) &&
    (settings.playerHdrOpaqueWindow || (settings.playerMpvEmbed && settings.playerHdrStage !== "off"));
  const selectedSubTrack = snap.subtitleTracks.find((t) => t.selected) ?? null;
  const subAssOverridden = settings.subAssOverride !== "no" && settings.subAssOverride !== "scale";
  const selectedAssSub = isAssTrack(selectedSubTrack);
  const selectedImageSub = isImageSubTrack(selectedSubTrack);
  // While Arabic is on its way the player draws no other subtitle.
  const arabicOnScreen = useArabicOwnsScreen();
  const subAssNative =
    !arabicOnScreen && subEmbed && selectedAssSub && (!subAssOverridden || !selectedSubTrack?.external);
  const subNativeRender =
    hdrNativeSurface || subAssNative || (subEmbed && selectedImageSub && !arabicOnScreen);
  const assNativeActive = selectedAssSub && (subNativeRender || !subEmbed);
  const imageNativeActive = selectedImageSub && (subNativeRender || !subEmbed);
  const mpvMediaReadyForStyle =
    snap.status !== "idle" &&
    snap.status !== "loading" &&
    (snap.durationSec > 0 ||
      snap.videoWidth > 0 ||
      snap.audioTracks.length > 0 ||
      snap.subtitleTracks.length > 0);
  const suppressHtmlSubs = subAssNative || hdrNativeSurface;
  useSubStyleApply({
    engine,
    settings,
    assNativeActive,
    imageNativeActive,
    bridgeReady,
    mediaReady: mpvMediaReadyForStyle,
    bridgeKey,
  });
  useEffect(() => {
    if (!subEmbed && !hdrNativeSurface) return;
    if (!bridgeReady) return;
    bridgeRef.current?.setSubVisible(subNativeRender);
  }, [subEmbed, hdrNativeSurface, subNativeRender, selectedSubTrack?.id, bridgeReady, bridgeKey]);
  useEffect(() => {
    clearImportedSubs();
  }, [src.meta.id]);

  const { captureExitSnapshot } = useExitSnapshot({
    src,
    engine,
    status: snap.status,
    durationSec: snap.durationSec,
    videoMountRef,
    resolvedImdbId,
    resolvedImdbVerified,
    seekPreviewEnabled: settings.seekPreviewEnabled,
  });

  useTraktScrobble({ src, covers: current.covers, snap });
  useSimklScrobble({ src, covers: current.covers, snap });
  const { url: playingUrl, headers: playingHeaders } = loaded ?? src;
  const download = useVideoDownload({ url: playingUrl, meta: src.meta, episode: src.episode });
  const doDownloadSubtitle = useCallback(async () => {
    const b = bridgeRef.current;
    if (!b) return;
    const base = src.episode
      ? `${src.meta.name ?? "Subtitle"} S${src.episode.season}E${src.episode.episode}`
      : src.meta.name ?? "Subtitle";
    const fileName = `${base.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Subtitle"}.srt`;
    await finishArabicFile(45_000);
    const res = await getCuesAnySource(b, playingUrl, playingHeaders);
    if (res.ok && res.source.cues.length > 0) {
      await downloadText(fileName, toSrt(res.source.cues), ["srt"], "Subtitle");
    }
  }, [bridgeRef, src.meta.name, src.episode, playingUrl, playingHeaders]);
  const canDownloadSub = snap.subtitleTracks.some((trk) => trk.selected);

  useEffect(() => {
    setPlayerActions({
      download: download.start,
      toggleFullscreen,
      canDownload: !!src.url,
      downloadSubtitle: doDownloadSubtitle,
      canDownloadSubtitle: canDownloadSub,
    });
    return () => setPlayerActions(null);
  }, [download.start, toggleFullscreen, src.url, doDownloadSubtitle, canDownloadSub]);

  useResumeAutosave({ src: current, snap, season, episode });
  useStremioSync({ src, covers: current.covers, snap, authKey, resolvedImdbId, resolvedImdbVerified, resolutionSettled, castActiveRef });
  usePowerInhibit(snap);
  const subDropToast = useSubDrop(bridgeRef, src.meta.id);

  useEffect(() => {
    const name = src.meta.name ?? "";
    const mediaTitle = src.episode
      ? `${name} · ${playedEpisodeLabel(src.episode, current.covers)}${src.episode.name ? ` · ${src.episode.name}` : ""}`
      : name;
    if (!mediaTitle) return;
    bridgeRef.current?.setMediaInfo?.({
      title: mediaTitle,
      artwork: src.meta.poster ?? undefined,
    });
  }, [engine, src.url, src.meta.name, src.meta.poster, src.episode, current.covers, snap.durationSec]);

  /** mpv shows subtitle files itself, not through the interface. */
  const subsDrawnByMpv = hdrNativeSurface || (engine === "mpv" && !subEmbed);

  return {
    resolvedImdbId,
    subAssNative: suppressHtmlSubs,
    subsDrawnByMpv,
    captureExitSnapshot,
    download,
    subDropToast: subDropToast ?? audioNotice,
  };
}
