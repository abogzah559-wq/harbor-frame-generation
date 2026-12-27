import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { getPlaybackPosition, usePlaybackFlag } from "@/lib/player/playback-clock";
import { pinPickerCache, unpinPickerCache } from "@/lib/picker-cache";
import { readResumeMs } from "@/lib/resume";
import { SHORT_PLAYBACK_SEC } from "@/lib/dead-streams";
import { savePlayback } from "@/lib/playback-history";
import { playedEpisodeLabel } from "@/lib/i18n/format";
import { episodeHint, shownEpisodes } from "@/lib/streams/episode-hint";
import { rememberSource } from "@/lib/streams/played-source";
import { resolveStream } from "@/lib/streams/resolve";
import type { ScoredStream } from "@/lib/streams/types";
import { registerStreamProxy } from "@/lib/stream-proxy";
import type { PlayerSrc } from "@/lib/view";
import { streamRefOf } from "@/views/play-picker/picker-utils";
import type { DebridStore } from "@/lib/debrid/types";

let checkShownThisSession = false;

/** What another source changes of the title that plays. */
type Switched = Pick<PlayerSrc, "url" | "subtitles" | "notWebReady" | "headers" | "streamRef" | "covers" | "autoFired" | "subtitle">;

export function useStreamSwitcher(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  src: PlayerSrc;
  snap: PlayerSnapshot;
  debrids: DebridStore[];
  tmdbKey?: string;
  /** Told the address the switcher opens itself, before it does. */
  openedRef: RefObject<string | null>;
}) {
  const { bridgeRef, src, snap, debrids, tmdbKey, openedRef } = params;
  const snapRef = useRef(snap);
  snapRef.current = snap;

  const checkShownRef = useRef(false);
  const [streamCheckOpen, setStreamCheckOpen] = useState(false);
  const isLive = src.meta.id?.startsWith("iptv:") ?? false;
  const startedEnough = usePlaybackFlag(() => getPlaybackPosition() >= 1.5);
  useEffect(() => {
    checkShownRef.current = false;
    setStreamCheckOpen(false);
  }, [src.url]);
  useEffect(() => {
    if (checkShownRef.current) return;
    if (checkShownThisSession) return;
    if (isLive) return;
    if (snap.status !== "playing" || !startedEnough) return;
    checkShownRef.current = true;
    checkShownThisSession = true;
    setStreamCheckOpen(true);
  }, [snap.status, startedEnough, src.url, isLive]);
  useEffect(() => {
    if (!streamCheckOpen) return;
    const t = window.setTimeout(() => setStreamCheckOpen(false), 5500);
    return () => window.clearTimeout(t);
  }, [streamCheckOpen]);

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [swapResolvingKey, setSwapResolvingKey] = useState<string | null>(null);
  const [switched, setSwitched] = useState<{ from: PlayerSrc; to: Switched } | null>(null);
  // Belongs to what was opened when it was picked: the next one starts with its own source.
  const to = switched?.from === src ? switched.to : null;
  const current = useMemo<PlayerSrc>(() => (to ? { ...src, ...to } : src), [src, to]);

  const swapAcRef = useRef<AbortController | null>(null);

  // Pin this item's streams in the picker cache for the whole playback session
  // so they survive the 30-min stale sweep. Without this, opening the switcher
  // after watching a while found a cold cache and fell back to the full picker.
  useEffect(() => {
    pinPickerCache(src.meta, src.episode);
    return () => unpinPickerCache(src.meta, src.episode);
  }, [src.meta, src.episode]);

  // Always open the in-place switcher overlay. NEVER navigate to the full
  // picker from here: that unmounts the player and stops the movie, which is
  // the "switching stream kicked me out of the movie" bug. The pinned cache
  // above keeps this item's streams available for the overlay.
  const pickAnother = useCallback(() => {
    setSwitcherOpen(true);
  }, []);

  const onSwitchStream = useCallback(
    async (stream: ScoredStream) => {
      const key = stream.infoHash ?? stream.url ?? `${stream.addonId}:${stream.title ?? ""}`;
      setSwapResolvingKey(key);
      swapAcRef.current?.abort();
      const ac = new AbortController();
      swapAcRef.current = ac;
      const known = await episodeHint(src.meta, src.episode, src.imdbId, tmdbKey);
      if (ac.signal.aborted) return;
      const hint = known && { ...known, byHand: true };
      const r = await resolveStream(stream, debrids, ac.signal, true, false, hint);
      if (ac.signal.aborted) return;
      if (!r.ok) {
        console.warn(`[player] stream swap failed: ${r.code}`);
        setSwapResolvingKey(null);
        return;
      }
      let playUrl = r.data.url;
      if (r.data.headers && Object.keys(r.data.headers).length > 0) {
        try {
          const proxied = await registerStreamProxy(r.data.url, r.data.headers);
          playUrl = proxied.url;
        } catch {
          if (ac.signal.aborted) return;
          setSwapResolvingKey(null);
          return;
        }
      }
      if (ac.signal.aborted) return;
      const b = bridgeRef.current;
      if (!b) {
        setSwapResolvingKey(null);
        return;
      }
      const position = getPlaybackPosition();
      const savedSec = readResumeMs(src.meta.id, src.episode?.season, src.episode?.episode) / 1000;
      const curDur = snapRef.current.durationSec;
      const currentIsStub = curDur > 0 && curDur < SHORT_PLAYBACK_SEC;
      const resumeAt = !currentIsStub && position > 5 ? position : savedSec;
      const streamRef = streamRefOf(stream, r.data);
      rememberSource(streamRef, { stream, url: r.data.url, packFiles: r.data.chosen?.videos });
      const covers = src.episode && r.data.episodes ? shownEpisodes(r.data.episodes, hint, src.episode.episode) : undefined;
      const label = (of?: number[]) => (src.episode ? playedEpisodeLabel(src.episode, of) : "");
      const subtitle = src.subtitle?.replace(label(src.covers), label(covers));
      const next = { url: playUrl, subtitles: r.data.subtitles, notWebReady: r.data.notWebReady };
      openedRef.current = playUrl;
      const opening = b.load({ ...next, startAtSec: resumeAt > 5 ? resumeAt : undefined });
      setSwitched({ from: src, to: { ...next, headers: undefined, streamRef, covers, autoFired: false, subtitle } });
      try {
        await opening;
        await b.play().catch(() => {});
      } catch (e) {
        console.warn("[player] stream swap failed", e);
      }
      if (src.meta.id && !src.meta.id.startsWith("iptv:")) {
        savePlayback(
          src.meta.id,
          { ...streamRef, url: playUrl, title: src.meta.name },
          src.episode?.season,
          src.episode?.episode,
        );
      }
      setSwapResolvingKey(null);
      setSwitcherOpen(false);
      checkShownRef.current = false;
      setStreamCheckOpen(false);
    },
    [debrids, tmdbKey, src, bridgeRef, openedRef],
  );

  // A source still being prepared is not for the episode opened meanwhile.
  useEffect(
    () => () => {
      swapAcRef.current?.abort();
      setSwapResolvingKey(null);
    },
    [src],
  );

  return {
    streamCheckOpen,
    setStreamCheckOpen,
    switcherOpen,
    setSwitcherOpen,
    swapResolvingKey,
    current,
    pickAnother,
    onSwitchStream,
  };
}
