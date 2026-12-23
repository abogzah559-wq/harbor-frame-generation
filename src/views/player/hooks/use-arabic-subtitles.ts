import { useEffect, useRef, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { getPlaybackPosition, subscribePlaybackClock } from "@/lib/player/playback-clock";
import { isImageSubTrack } from "@/lib/player/sub-format";
import { readPlayerPrefs, writePlayerPrefs } from "@/lib/player-prefs";
import type { Settings } from "@/lib/settings";
import { embeddedFeed, playerReader } from "@/lib/subtitles/ai/embedded";
import { createGemini } from "@/lib/subtitles/ai/gemini";
import { createGoogle } from "@/lib/subtitles/ai/google";
import { setLiveCues, setLiveMode, setLivePlayback } from "@/lib/subtitles/ai/live";
import { ArabicSession, type SessionStart } from "@/lib/subtitles/ai/session";
import { alreadySearched, forgetSearch, onSubsSignal, setFinishArabic, setSubsState } from "@/lib/subtitles/ai/state";
import { episodeFile, loadSaved, writeSaved, writeSubtitle } from "@/lib/subtitles/ai/store";
import { isOurTrack } from "@/lib/subtitles/ai/tracks";
import { estimateSubtitleOffset } from "@/lib/subtitles/auto-sync";
import { resolveReadableUrl } from "@/lib/subtitles/extract";
import { normalizeLang, pickBestTrack } from "@/lib/subtitles/language";
import { fetchAndParse } from "@/lib/subtitles/parser";
import type { PlayerSrc } from "@/lib/view";
import { isLoopback } from "./use-auto-sync";
import { blockWords, trackMatchesWords } from "./use-track-autoload";

const TICK_MS = 500;

/** Pauses after a refusal are shared by every episode. */
const google = createGoogle();
const log = (message: string) => console.warn(`[ai-sub] ${message}`);

/** What the viewer decided for this title before it started. */
function earlierChoice(src: PlayerSrc, settings: Settings): SessionStart["choice"] {
  const pre = src.subtitlePreselect;
  if (pre?.off) return "off";
  if (pre?.url) return "other";
  const prefs = readPlayerPrefs(src.meta.id);
  if (prefs?.subsOff ?? settings.subtitlesOffByDefault) return "off";
  return prefs?.ownSubLang && prefs.subLang ? "other" : null;
}

/** Arabic subtitles by themselves: a ready one when there is, else a translation. */
export function useArabicSubtitles(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  bridgeReady: boolean;
  src: PlayerSrc;
  snap: PlayerSnapshot;
  settings: Settings;
  season: number | undefined;
  episode: number | undefined;
  subsDrawnByMpv: boolean;
}) {
  const { bridgeRef, bridgeReady, src, snap, settings, season, episode, subsDrawnByMpv } = params;
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const srcRef = useRef(src);
  srcRef.current = src;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sessionRef = useRef<ArabicSession | null>(null);

  const key = settings.geminiKey?.trim() ?? "";
  const metaId = src.meta.id;
  const live = src.isLive === true || metaId?.startsWith("iptv:");
  useEffect(() => {
    if (live || !bridgeReady) return;
    const s = srcRef.current;
    const name = episodeFile(metaId, season, episode);
    const words = blockWords(settingsRef.current);
    const align = settingsRef.current.subtitleAutoSync && !isLoopback(s.url);
    const session = new ArabicSession(
      {
        now: Date.now,
        position: () => getPlaybackPosition() - snapRef.current.subDelaySec,
        google,
        gemini: key ? createGemini(key) : null,
        log,
        select: (id) => bridgeRef.current?.setSubtitleTrack(id),
        addTrack: (path, title) => bridgeRef.current?.addSubtitle(path, "ar", title, true) ?? Promise.resolve(false),
        removeTrack: (id) => void invoke("mpv_command", { cmd: ["sub-remove", Number(id)] }).catch(() => {}),
        blocked: (t) => trackMatchesWords(t, words),
        original: (tracks) => {
          const own = tracks.filter((t) => !isOurTrack(t) && !t.forced);
          const best = pickBestTrack(own, settingsRef.current.preferredSubLangs ?? []);
          return (best ?? own.find((t) => t.default) ?? own.find(isImageSubTrack) ?? own[0])?.id ?? null;
        },
        load: () => loadSaved(name),
        save: (data) => void writeSaved(name, data),
        writeFile: (cues, variant) => writeSubtitle(variant ? `${name}-b` : name, cues),
        readExternal: async (url) => {
          const readable = await resolveReadableUrl(url);
          return readable ? fetchAndParse(readable) : [];
        },
        openEmbedded: (index, events) => embeddedFeed(playerReader(s.url, index, s.headers), events),
        align: align
          ? async (cues) => {
              const r = await estimateSubtitleOffset({
                mediaUrl: s.url,
                headers: s.headers,
                cues: cues.map((c) => [c.start, c.end] as [number, number]),
                durationSec: snapRef.current.durationSec,
                infoHash: null,
              }).catch(() => null);
              return r && ((t: number) => t + r.offsetSec + (r.ratio - 1) * t);
            }
          : undefined,
        setMode: setLiveMode,
        setCues: setLiveCues,
        setState: setSubsState,
      },
      {
        url: s.url,
        title: s.meta.name ?? "",
        auto: settingsRef.current.aiAutoTranslate,
        choice: earlierChoice(s, settingsRef.current),
        searched: alreadySearched(s.url),
      },
    );
    sessionRef.current = session;
    const offSignal = onSubsSignal((signal) => {
      // Asked for by hand: remembered like any other choice in the menu.
      if (signal.type === "translate") writePlayerPrefs(metaId, { subLang: "ar", subsOff: false, ownSubLang: false });
      session.signal(signal);
    });
    setFinishArabic((limitMs) => session.finish(limitMs));
    const timer = window.setInterval(() => session.update(), TICK_MS);
    let last = getPlaybackPosition();
    const offClock = subscribePlaybackClock(() => {
      const pos = getPlaybackPosition();
      if (Math.abs(pos - last) > 3) session.update();
      last = pos;
    });
    return () => {
      window.clearInterval(timer);
      offClock();
      offSignal();
      setFinishArabic(null);
      sessionRef.current = null;
      session.close();
    };
  }, [bridgeReady, live, src.url, metaId, season, episode, key, settings.aiAutoTranslate, settings.subtitleAutoSync, bridgeRef]);

  useEffect(() => forgetSearch, [src.url]);

  const playing = snap.status === "playing";
  const open = snap.durationSec > 0 || snap.audioTracks.length > 0 || snap.subtitleTracks.length > 0;
  const audioLang = snap.audioTracks.find((t) => t.selected)?.lang;
  useEffect(() => {
    sessionRef.current?.update({
      open,
      tracks: snap.subtitleTracks,
      audioLang: normalizeLang(audioLang) || undefined,
      playing,
      native: subsDrawnByMpv,
    });
  }, [open, snap.subtitleTracks, audioLang, playing, subsDrawnByMpv, bridgeReady, src.url, key]);

  useEffect(() => {
    setLivePlayback({ playing, rate: snap.rate, delaySec: snap.subDelaySec });
  }, [playing, snap.rate, snap.subDelaySec]);
}
