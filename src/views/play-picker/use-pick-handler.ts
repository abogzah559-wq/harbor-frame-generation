import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { DebridStore } from "@/lib/debrid/types";
import { savePlayback } from "@/lib/playback-history";
import { saveSeasonLock } from "@/lib/season-lock";
import { markStreamDead, recordStubEvent } from "@/lib/dead-streams";

const PREFLIGHT_STUB_TTL_MS = 15 * 60 * 1000;
const SAME_SOURCE_MAX_RETRIES = 4;
const SAME_SOURCE_RETRY_DELAY_MS = 1500;
/** Sources that turn out to be the episode before, until the viewer is asked. */
const MAX_SAME_FILE = 3;
import { engineP2pEligible } from "@/lib/torrent/stremio-stream";
import { hasUncachedMarker } from "@/lib/streams/cached";
import { preflightCheck } from "@/lib/streams/preflight";
import { resolveStream } from "@/lib/streams/resolve";
import { EPISODE_NOT_FOUND, packEpisodes } from "@/lib/streams/episode-file";
import { episodeHint, shownEpisodes } from "@/lib/streams/episode-hint";
import { identityOf, isFileOfAnother } from "@/lib/streams/episode-identity";
import { judgeStream, logEpisode } from "@/lib/streams/stream-episode";
import { rememberSource } from "@/lib/streams/played-source";
import { fileBefore } from "@/lib/streams/same-release";
import { registerStreamProxy } from "@/lib/stream-proxy";
import type { ScoredStream } from "@/lib/streams/types";
import type { PlayInvite, SourceDescriptor } from "@/lib/together/protocol";
import { buildPlayInvite } from "@/lib/together/build-invite";
import { type PlayEpisode, type PlayerSrc } from "@/lib/view";
import { openInAppBrowser, openUrl } from "@/lib/window";
import { enqueueDownload } from "@/lib/download/downloads-store";
import { humanError, isDebridFailure, streamRefOf } from "./picker-utils";
import { t } from "@/lib/i18n";
import { episodeNumber, playedEpisodeLabel } from "@/lib/i18n/format";

export function usePickHandler({
  meta,
  imdbId,
  imdbIdVerified,
  episode,
  attempt,
  resume,
  debrids,
  isCached,
  seasonLock,
  p2pAutoConsent,
  inSession,
  canInvite,
  hostSource,
  inviteSentRef,
  sendInvite,
  claimHost,
  openPlayer,
  intent,
  onDownloadStarted,
  autoActive,
  autoAttemptIdx,
  autoCandidatesLength,
  pipelineDone,
  tmdbKey,
  autoFiredRef,
  setAutoAttemptIdx,
  setAutoExhausted,
  setFailedStreams,
  setResolveError,
  setNotInSources,
  setResolving,
}: {
  meta: Meta;
  imdbId?: string | null;
  imdbIdVerified?: boolean;
  episode?: PlayEpisode;
  attempt?: number;
  resume?: boolean;
  debrids: DebridStore[];
  isCached: (s: ScoredStream) => boolean;
  seasonLock: boolean;
  p2pAutoConsent: boolean;
  inSession: boolean;
  canInvite: boolean;
  /** What the one who leads the room plays. */
  hostSource?: SourceDescriptor | null;
  inviteSentRef: React.MutableRefObject<string | null>;
  sendInvite: (invite: PlayInvite) => void;
  claimHost: (fresh: boolean) => void;
  openPlayer: (src: PlayerSrc) => void;
  intent?: "play" | "download" | "download-season";
  onDownloadStarted?: (label?: string | null) => void;
  autoActive: boolean;
  autoAttemptIdx: number;
  autoCandidatesLength: number;
  pipelineDone: boolean;
  tmdbKey: string | undefined;
  autoFiredRef: React.MutableRefObject<boolean>;
  setAutoAttemptIdx: Dispatch<SetStateAction<number>>;
  setAutoExhausted: Dispatch<SetStateAction<boolean>>;
  setFailedStreams: Dispatch<SetStateAction<Set<ScoredStream>>>;
  setResolveError: (msg: string | null) => void;
  setNotInSources: (missing: boolean) => void;
  setResolving: Dispatch<SetStateAction<{ stream: ScoredStream } | null>>;
}) {
  const [queuedHash, setQueuedHash] = useState<string | null>(null);
  const [debridDown, setDebridDown] = useState(false);
  const [p2pConfirm, setP2pConfirm] = useState<{ stream: ScoredStream; forceP2p?: boolean } | null>(null);
  const debridFailStreakRef = useRef(0);
  const resolveAcRef = useRef<AbortController | null>(null);
  const autoPickRef = useRef(false);
  const sameSourceRetryRef = useRef(0);
  const retryTimerRef = useRef<number | null>(null);

  const scheduleSameSourceRetry = (
    stream: ScoredStream,
    committed: boolean,
    forceP2p: boolean,
  ): boolean => {
    if (!seasonLock && autoActive) return false;
    if (sameSourceRetryRef.current >= SAME_SOURCE_MAX_RETRIES) return false;
    const n = (sameSourceRetryRef.current += 1);
    const delay = SAME_SOURCE_RETRY_DELAY_MS * n;
    console.warn(`[picker] same-source retry ${n}/${SAME_SOURCE_MAX_RETRIES} in ${delay}ms`);
    if (retryTimerRef.current != null) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = window.setTimeout(() => {
      void resolveAndOpen(stream, committed, forceP2p);
    }, delay);
    return true;
  };

  // More sources come in while one is being opened.
  const autoRef = useRef({ active: autoActive, idx: autoAttemptIdx, length: autoCandidatesLength, done: pipelineDone });
  autoRef.current = { active: autoActive, idx: autoAttemptIdx, length: autoCandidatesLength, done: pipelineDone };
  const hasNext = (stream: ScoredStream) => {
    const { active, idx, length, done } = autoRef.current;
    return active && (idx + 1 < length || (!!stream.goesOn && !done));
  };
  const advanceAuto = (stream: ScoredStream) => {
    if (!autoRef.current.active) return;
    if (hasNext(stream)) {
      autoFiredRef.current = false;
      setAutoAttemptIdx(autoRef.current.idx + 1);
    } else {
      setAutoExhausted(true);
    }
  };
  const sameFileRef = useRef(0);

  const resolveAndOpen = async (stream: ScoredStream, userCommitted: boolean, forceP2p = false) => {
    const ac = new AbortController();
    resolveAcRef.current?.abort();
    resolveAcRef.current = ac;
    let opened = false;
    try {
      if (intent === "download-season" && stream.infoHash) {
        const label =
          [stream.resolution, stream.source].filter(Boolean).join(" ") ||
          stream.parsedTitle ||
          stream.title ||
          stream.name ||
          stream.addonName ||
          null;
        let enqueued = 0;
        for (const d of debrids) {
          if (ac.signal.aborted) break;
          if (!d.listTorrentFiles) continue;
          const filesResult = await d.listTorrentFiles(stream.infoHash, ac.signal);
          if (!filesResult.ok || filesResult.data.length === 0) continue;
          const videoFiles = filesResult.data.filter((f) =>
            /\.(mkv|mp4|avi|m4v|webm|ts|mov|wmv)$/i.test(f.name),
          );
          if (videoFiles.length === 0) continue;
          const seaNum = episode?.season ?? 1;
          const of = await episodeHint(meta, episode, imdbId, tmdbKey);
          const numbers = packEpisodes(videoFiles, seaNum, null, of?.season === seaNum ? of : undefined);
          // Names that say nothing at all: the order of the files is all there is.
          const inOrder = numbers.every((n) => n == null);
          for (let i = 0; i < videoFiles.length; i++) {
            if (ac.signal.aborted) break;
            const file = videoFiles[i];
            const epNum = numbers[i] ?? (inOrder ? i + 1 : null);
            if (!file.url || epNum == null) continue;
            await enqueueDownload({
              meta,
              episode: { season: seaNum, episode: epNum },
              streamLabel: `${label} S${String(seaNum).padStart(2, "0")}E${String(epNum).padStart(2, "0")}`,
              url: file.url,
            });
            enqueued++;
          }
          if (enqueued > 0) break;
        }
        if (enqueued > 0) {
          onDownloadStarted?.(t("{n} episodes", { n: enqueued }));
          opened = true;
          setResolving(null);
          return;
        }
      }

      const known = await episodeHint(meta, episode, imdbId, tmdbKey);
      if (ac.signal.aborted) return;
      const theirs = !!hostSource?.infoHash && stream.infoHash?.toLowerCase() === hostSource.infoHash.toLowerCase();
      const hint = known && {
        ...known,
        byHand: !autoPickRef.current,
        after: stream.goesOn && episode ? fileBefore(stream, meta.id, episode) : null,
        shared: theirs && stream.fileIdx === hostSource.fileIdx,
      };
      const r = await resolveStream(stream, debrids, ac.signal, userCommitted, forceP2p, hint);
      if (ac.signal.aborted) return;
      if (!r.ok) {
        if (r.code === "web-page" && r.webUrl) {
          openInAppBrowser(r.webUrl, stream.title ?? stream.name ?? meta.name);
          opened = true;
          setResolving(null);
          return;
        }
        setFailedStreams((prev) => new Set(prev).add(stream));
        const isDebridSide = isDebridFailure(r.code, r.tried);
        if (isDebridSide && scheduleSameSourceRetry(stream, userCommitted, forceP2p)) return;
        if (isDebridSide && debrids.length > 0) {
          debridFailStreakRef.current += 1;
          if (debridFailStreakRef.current >= 2) {
            setDebridDown(true);
            if (autoActive) setAutoExhausted(true);
            return;
          }
        } else {
          debridFailStreakRef.current = 0;
        }
        setNotInSources(r.code === EPISODE_NOT_FOUND);
        if (!hasNext(stream)) setResolveError(humanError(r.code));
        advanceAuto(stream);
        return;
      }
      debridFailStreakRef.current = 0;
      const streamRef = streamRefOf(stream, r.data);
      const covers = episode && r.data.episodes ? shownEpisodes(r.data.episodes, hint, episode.episode) : undefined;
      if (episode && intent !== "download" && intent !== "download-season") {
        const at = { metaId: meta.id, season: episode.season, episode: episode.episode };
        const said = streamRef.sure || judgeStream(stream, hint).verdict === "same";
        if (autoPickRef.current && !said && !hostSource && isFileOfAnother(at, identityOf(streamRef, r.data.url))) {
          logEpisode(
            hint,
            { addon: stream.addonName, infoHash: stream.infoHash, fileIdx: streamRef.fileIdx, name: streamRef.fileName },
            "the file of the episode before, turned down",
          );
          setFailedStreams((prev) => new Set(prev).add(stream));
          sameFileRef.current += 1;
          setNotInSources(true);
          if (sameFileRef.current >= MAX_SAME_FILE) setAutoExhausted(true);
          else advanceAuto(stream);
          if (sameFileRef.current >= MAX_SAME_FILE || !hasNext(stream)) setResolveError(humanError(EPISODE_NOT_FOUND));
          return;
        }
      }
      let playUrl = r.data.url;
      if (intent !== "download" && r.data.headers && Object.keys(r.data.headers).length > 0) {
        try {
          const proxied = await registerStreamProxy(r.data.url, r.data.headers);
          playUrl = proxied.url;
        } catch (e) {
          setFailedStreams((prev) => new Set(prev).add(stream));
          if (!hasNext(stream)) setResolveError("Could not start the local stream proxy. Pick another stream.");
          advanceAuto(stream);
          return;
        }
      }
      const preflight =
        intent === "download" || r.via === "p2p" || r.via === "direct"
          ? ({ ok: true } as const)
          : await preflightCheck(playUrl, ac.signal);
      if (ac.signal.aborted) return;
      if (!preflight.ok && preflight.reason === "stub") {
        setFailedStreams((prev) => new Set(prev).add(stream));
        const reasonStr = `preflight_stub_${preflight.sizeBytes ?? 0}b`;
        markStreamDead({ url: r.data.url }, reasonStr, PREFLIGHT_STUB_TTL_MS);
        console.warn(
          `[picker] preflight detected stub (${preflight.sizeBytes ?? "unknown"} bytes); skipping`,
        );
        if (!autoActive && !forceP2p && engineP2pEligible(stream)) {
          setResolving(null);
          setP2pConfirm({ stream, forceP2p: true });
          return;
        }
        if (scheduleSameSourceRetry(stream, userCommitted, forceP2p)) return;
        recordStubEvent(reasonStr);
        advanceAuto(stream);
        if (!autoActive) {
          setResolveError("This source isn't ready on your debrid yet. Try it again in a moment or pick another.");
        }
        return;
      }
      if (intent === "download" || intent === "download-season") {
        const label =
          [stream.resolution, stream.source].filter(Boolean).join(" ") ||
          stream.parsedTitle ||
          stream.title ||
          stream.name ||
          stream.addonName ||
          null;
        void enqueueDownload({ meta, episode, streamLabel: label, url: r.data.url, headers: r.data.headers });
        opened = true;
        setResolving(null);
        onDownloadStarted?.(label);
        return;
      }
      if (inSession && canInvite && inviteSentRef.current == null) {
        claimHost(true);
        sendInvite(buildPlayInvite(meta, episode));
        inviteSentRef.current = `${meta.id}|${episode?.season ?? ""}|${episode?.episode ?? ""}`;
      }
      rememberSource(streamRef, { stream, url: r.data.url, packFiles: r.data.chosen?.videos });
      openPlayer({
        meta,
        imdbId: imdbId ?? undefined,
        imdbIdVerified: imdbIdVerified === true,
        episode,
        covers,
        url: playUrl,
        title: episode ? episode.name || t("Episode {n}", { n: episodeNumber(episode, covers) }) : meta.name,
        subtitle: episode ? `${meta.name} · ${playedEpisodeLabel(episode, covers)}` : meta.releaseInfo,
        notWebReady: r.data.notWebReady,
        subtitles: r.data.subtitles,
        attempt: attempt ?? 0,
        passedOver: autoPickRef.current ? autoRef.current.idx : undefined,
        autoFired: autoPickRef.current,
        resume: !!resume,
        streamRef,
      });
      opened = true;
      sameSourceRetryRef.current = 0;
      if (meta.id && !meta.id.startsWith("iptv:")) {
        const entry = { ...streamRef, url: playUrl, title: meta.name };
        savePlayback(meta.id, entry, episode?.season, episode?.episode);
        if (seasonLock && episode && meta.type === "series") {
          saveSeasonLock(meta.id, entry, episode.season ?? null);
        }
      }
    } finally {
      if (!opened && !ac.signal.aborted) {
        setResolving(null);
      }
    }
  };

  const startResolve = (stream: ScoredStream, committed: boolean, forceP2p = false) => {
    setResolveError(null);
    setQueuedHash(null);
    sameSourceRetryRef.current = 0;
    if (retryTimerRef.current != null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setResolving({ stream });
    void resolveAndOpen(stream, committed, forceP2p);
  };

  const onPlay = (stream: ScoredStream, committed = true, skipP2pConfirm = false, auto = false) => {
    autoPickRef.current = auto;
    if (!stream.url && stream.externalUrl) {
      openUrl(stream.externalUrl);
      return;
    }
    if (!stream.url && stream.ytId) {
      openUrl(`https://www.youtube.com/watch?v=${stream.ytId}`);
      return;
    }
    if (
      intent !== "download" &&
      committed &&
      !skipP2pConfirm &&
      !p2pAutoConsent &&
      !isCached(stream) &&
      engineP2pEligible(stream) &&
      (hasUncachedMarker(stream) || (!stream.url && debrids.length === 0))
    ) {
      setP2pConfirm({ stream });
      return;
    }
    startResolve(stream, committed);
  };

  const confirmP2p = () => {
    const c = p2pConfirm;
    setP2pConfirm(null);
    if (c?.stream) startResolve(c.stream, true, c.forceP2p ?? false);
  };
  const cancelP2p = () => setP2pConfirm(null);

  const onCache = async (stream: ScoredStream) => {
    setResolveError(null);
    setQueuedHash(null);
    if (!stream.infoHash) {
      setResolveError(humanError("no-source"));
      return;
    }
    const target = debrids.find((d) => d.queueCache);
    if (!target?.queueCache) {
      setResolveError("Your debrid service doesn't support queueing torrents from Harbor yet.");
      return;
    }
    setResolving({ stream });
    const ac = new AbortController();
    resolveAcRef.current?.abort();
    resolveAcRef.current = ac;
    const r = await target.queueCache(stream.infoHash, ac.signal);
    if (ac.signal.aborted) return;
    setResolving(null);
    if (!r.ok) {
      setResolveError(humanError(r.code));
      return;
    }
    setQueuedHash(stream.infoHash);
  };

  useEffect(
    () => () => {
      resolveAcRef.current?.abort();
      if (retryTimerRef.current != null) window.clearTimeout(retryTimerRef.current);
    },
    [],
  );

  const resetDebridDown = () => {
    debridFailStreakRef.current = 0;
    setDebridDown(false);
  };

  const abortResolve = () => resolveAcRef.current?.abort();

  return { onPlay, onCache, queuedHash, debridDown, resetDebridDown, abortResolve, p2pConfirm, confirmP2p, cancelP2p };
}
