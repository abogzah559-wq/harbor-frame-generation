import { useEffect, useRef, type RefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { PlayerBridge, PlayerSnapshot, PlayerSource } from "@/lib/player/bridge";
import { getPlaybackPosition, subscribePlaybackClock } from "@/lib/player/playback-clock";
import { isImageSubTrack } from "@/lib/player/sub-format";
import { readPlayerPrefs, writePlayerPrefs } from "@/lib/player-prefs";
import type { Settings } from "@/lib/settings";
import { embeddedFeed, playerReader } from "@/lib/subtitles/ai/embedded";
import { geminiFor } from "@/lib/subtitles/ai/gemini";
import { createGoogle } from "@/lib/subtitles/ai/google";
import { setLiveCues, setLiveMode, setLivePlayback } from "@/lib/subtitles/ai/live";
import { ArabicSession, type SessionStart } from "@/lib/subtitles/ai/session";
import { alreadySearched, forgetHolds, forgetSearch, onSubsSignal, setFinishArabic, setSubsState, subsHeld } from "@/lib/subtitles/ai/state";
import { episodeFile, loadSaved, writeSaved, writeSubtitle } from "@/lib/subtitles/ai/store";
import { isArabicTrack, isOurTrack } from "@/lib/subtitles/ai/tracks";
import { estimateSubtitleOffset } from "@/lib/subtitles/auto-sync";
import { resolveReadableUrl } from "@/lib/subtitles/extract";
import { normalizeLang, pickBestTrack } from "@/lib/subtitles/language";
import { fetchAndParse } from "@/lib/subtitles/parser";
import type { PlayerSrc } from "@/lib/view";
import { startChoice } from "../viewer-subtitle";
import { isLoopback } from "./use-auto-sync";
import { blockWords, trackMatchesWords } from "./use-track-autoload";

const TICK_MS = 500;

/** Pauses after a refusal are shared by every episode. */
const google = createGoogle();
const log = (message: string) => console.warn(`[ai-sub] ${message}`);

/** What the viewer pressed for this title before it started. */
function earlierChoice(src: PlayerSrc, settings: Settings): SessionStart["choice"] {
  const pre = startChoice(src, settings.aiAutoTranslate);
  if (pre?.off) return "off";
  if (pre?.url) return isArabicTrack(pre) && !pre.byHand ? null : "other";
  const choice = readPlayerPrefs(src.meta.id)?.subChoice;
  // The next episode may come without an Arabic subtitle of its own.
  if (choice && choice !== "ready") return choice === "off" ? "off" : "other";
  return settings.subtitlesOffByDefault ? "off" : null;
}

/** Arabic subtitles by themselves: Gemini's when there is a key, else a ready one, else Google's. */
export function useArabicSubtitles(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  bridgeReady: boolean;
  src: PlayerSrc;
  title: string;
  loaded: PlayerSource | null;
  snap: PlayerSnapshot;
  settings: Settings;
  season: number | undefined;
  episode: number | undefined;
  subsDrawnByMpv: boolean;
}) {
  const { bridgeRef, bridgeReady, src, title, loaded, snap, settings, season, episode, subsDrawnByMpv } = params;
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const srcRef = useRef(src);
  srcRef.current = src;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const loadedRef = useRef(loaded);
  loadedRef.current = loaded;
  const sessionRef = useRef<ArabicSession | null>(null);
  /** The viewer's decision outlives the source it was made with. */
  const decidedRef = useRef<{ title: string } & ArabicSession["decision"]>(null);

  const key = settings.geminiKey?.trim() ?? "";
  const metaId = src.meta.id;
  const live = src.isLive === true || metaId?.startsWith("iptv:");
  // The same file opened again goes on with the same session.
  const file = loaded && JSON.stringify([loaded.url, loaded.headers]);
  useEffect(() => {
    const open = loadedRef.current;
    if (live && bridgeReady && open) log("auto: skipped (a live channel)");
    if (live || !bridgeReady || !open) return;
    const s = srcRef.current;
    const decided = decidedRef.current?.title === title ? decidedRef.current : null;
    const name = episodeFile(metaId, season, episode);
    const words = blockWords(settingsRef.current);
    const align = settingsRef.current.subtitleAutoSync && !isLoopback(open.url);
    const session = new ArabicSession(
      {
        now: Date.now,
        position: () => getPlaybackPosition() - snapRef.current.subDelaySec,
        google,
        gemini: key ? geminiFor(key) : null,
        log,
        select: (id) => bridgeRef.current?.setSubtitleTrack(id),
        addTrack: (path, title) => bridgeRef.current?.addSubtitle(path, "ar", title, true) ?? Promise.resolve(false),
        removeTrack: (id) => void invoke("mpv_command", { cmd: ["sub-remove", Number(id)] }).catch(() => {}),
        held: subsHeld,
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
        openEmbedded: (index, events) => embeddedFeed(playerReader(open.url, index, open.headers), events),
        align: align
          ? async (cues) => {
              const r = await estimateSubtitleOffset({
                mediaUrl: open.url,
                headers: open.headers,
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
        url: open.url,
        title: s.meta.name ?? "",
        auto: settingsRef.current.aiAutoTranslate,
        choice: decided ? decided.choice : earlierChoice(s, settingsRef.current),
        forced: decided?.forced,
        readyFirst: readPlayerPrefs(s.meta.id)?.subChoice === "ready",
        searched: alreadySearched(open.url),
      },
    );
    sessionRef.current = session;
    const offSignal = onSubsSignal((signal) => {
      // Asked for by hand: an earlier choice for this title does not count any more.
      if (signal.type === "translate" || signal.type === "automatic") writePlayerPrefs(metaId, { subChoice: undefined });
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
      decidedRef.current = { title, ...session.decision };
      session.close();
    };
  }, [bridgeReady, live, file, title, metaId, season, episode, key, settings.aiAutoTranslate, settings.subtitleAutoSync, bridgeRef]);

  useEffect(() => forgetSearch, [file]);
  useEffect(() => forgetHolds, [title]);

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
  }, [open, snap.subtitleTracks, audioLang, playing, subsDrawnByMpv, bridgeReady, file, title, key]);

  useEffect(() => {
    setLivePlayback({ playing, rate: snap.rate, delaySec: snap.subDelaySec });
  }, [playing, snap.rate, snap.subDelaySec]);
}
