/**
 * Settings that change what another setting does, in the order the player
 * really applies them. Each function returns the text for the row that loses:
 * `lock` when its switch has no effect at all, `note` when it still has one.
 */
import type { Settings } from "@/lib/settings";

export type Conflict = { lock?: string; note?: string };

type SvpSettings = Pick<Settings, "playerSvp" | "svpVpyPath" | "svpScope">;

/** The same test the player makes before it hands frames to SVP. */
export function svpActive(s: SvpSettings): boolean {
  return s.playerSvp && !!s.svpVpyPath;
}

/** SVP writes its own hwdec line after the one from this setting. */
export function decodingConflict(s: SvpSettings & Pick<Settings, "mpvHwdec">, boost: boolean): Conflict {
  if (svpActive(s)) {
    return s.svpScope === "all"
      ? { lock: "SVP is on and picks its own decoding mode, so this choice has no effect. Turn off SVP in Anime to use it." }
      : { note: "SVP picks its own decoding mode for the content it smooths. This choice applies to everything else." };
  }
  if (boost && s.mpvHwdec === "on") {
    return { note: "While Boost generates frames, Harbor uses a copy mode it can read, then goes back to your choice." };
  }
  return {};
}

/** The player skips its own smoothing for every title while SVP is on, whatever SVP is limited to. */
export function motionConflict(s: SvpSettings, boost: boolean): Conflict {
  if (svpActive(s)) {
    return { lock: "SVP is already handling frame interpolation. Turn off SVP below to use this instead. Running both delays the audio." };
  }
  if (boost) return { note: "When you turn on frame generation from Boost in the player, it takes care of smoothness and this adds nothing." };
  return {};
}

/** All three are video filters on the same picture: RTX is left out while SVP is on, and waits while Boost has a filter. */
export function rtxConflict(s: SvpSettings & Pick<Settings, "mpvHwdec">, boost = false): Conflict {
  if (svpActive(s)) return { lock: "Off while SVP is on: both work on the same picture. Turn off SVP in Anime to use it." };
  if (s.mpvHwdec === "off") return { note: "It needs the graphics card to decode the video, and Hardware acceleration is set to the CPU." };
  if (boost) return { note: "While Boost generates frames, RTX HDR waits, then comes back when you turn Boost off." };
  return {};
}

/** Two frame generators in one filter chain: nothing stops them from running together. */
export function svpNote(s: SvpSettings, boost: boolean): string | undefined {
  return boost && svpActive(s)
    ? "Don't turn on frame generation from Boost while SVP is on. Both would generate frames, which is heavy and looks worse."
    : undefined;
}

type SubtitleSettings = Pick<Settings, "preferEmbeddedSubs" | "forcedSubsWhenNativeAudio" | "subtitlePreselect">;

/** Language first, then forced-only, then embedded; a choice made before playback replaces all of it. */
export function subtitleNotes(s: SubtitleSettings): { embedded?: string; forced?: string; preselect?: string } {
  return {
    embedded: s.preferEmbeddedSubs
      ? s.forcedSubsWhenNativeAudio
        ? "Language comes first: an Arabic subtitle still wins over an embedded one in another language. When the audio is in your language, the option below decides."
        : "Language comes first: an Arabic subtitle still wins over an embedded one in another language."
      : undefined,
    forced: s.forcedSubsWhenNativeAudio
      ? "Comes before the embedded option above when the audio is in your language."
      : undefined,
    preselect: s.subtitlePreselect
      ? "What you pick there replaces the automatic options above. Episodes that start on their own still use them."
      : undefined,
  };
}

type TorrentSettings = Pick<
  Settings,
  "directTorrentStream" | "remoteStreamServerUrl" | "remoteStreamServerStrict" | "streamCacheRetentionHours"
>;

/** A server of your own plays torrents whatever this PC is allowed to do. */
export function torrentConflicts(s: TorrentSettings): { direct?: string; consent?: string; watched?: string } {
  const remote = !!s.remoteStreamServerUrl;
  return {
    direct:
      remote && !s.remoteStreamServerStrict && !s.directTorrentStream
        ? "Your streaming server still plays torrents. This only stops this PC from doing it."
        : undefined,
    consent:
      !remote && !s.directTorrentStream
        ? "Direct torrent streaming is off, so there is nothing to confirm. Turn it on above to use this."
        : undefined,
    watched:
      s.streamCacheRetentionHours === 0
        ? "“Keep cached files for” is off, so every file already goes when you leave the player."
        : undefined,
  };
}

/** The first switch builds the Simkl rows; the two below add rows to them. */
export function simklRailsLock(s: Pick<Settings, "simklHomeRailsEnabled">): string | undefined {
  return s.simklHomeRailsEnabled ? undefined : "Turn on “Show Simkl rails on Home” above first.";
}

/** The weak-PC picture profile also keeps Anime4K on its light shaders. */
export function anime4kTierNote(s: Pick<Settings, "mpvQuality" | "playerAnime4kTier">): string | undefined {
  return s.mpvQuality === "performance" && s.playerAnime4kTier === "hq"
    ? "“Smooth on weak PCs” is chosen in Video, so Anime4K runs its light version until you change that."
    : undefined;
}
