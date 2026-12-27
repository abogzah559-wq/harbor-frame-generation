import { useEffect, useRef, useState } from "react";
import type { ScoredStream } from "@/lib/streams/types";
import type { SourceDescriptor } from "@/lib/together/protocol";
import { engineP2pEligible } from "@/lib/torrent/stremio-stream";
import type { EpisodeHint } from "@/lib/streams/episode-file";
import type { PlayedEpisode } from "@/lib/streams/episode-identity";
import { releaseDistance } from "@/lib/streams/same-release";
import { judgeStream } from "@/lib/streams/stream-episode";
import { hasInstantMarker, streamMatchesLangs } from "./picker-utils";

const AUTO_SETTLE_MS = 1500;
const AUTO_SETTLE_PACK_MS = 4000;
const HIGH_CONFIDENCE_GRACE_MS = 350;
const HOST_SOURCE_WAIT_MS = 12_000;

export function useAutoFire(args: {
  autoActive: boolean;
  rememberedHandledFirst?: boolean;
  attempt?: number;
  autoCandidates: ScoredStream[];
  resolving: unknown;
  autoAttemptIdx: number;
  autoSettleReady: boolean;
  pipelineDone: boolean;
  firstResultAt: number | null;
  isCached: (s: ScoredStream) => boolean;
  p2pAutoConsent: boolean;
  preferredLangs: string[];
  hasStrongAddon: boolean;
  isTorrentioStream: (s: ScoredStream) => boolean;
  expectHostSource?: boolean;
  hostSource?: SourceDescriptor | null;
  hint?: EpisodeHint;
  before?: PlayedEpisode | null;
  setAutoExhausted: (v: boolean) => void;
  autoFiredRef: React.MutableRefObject<boolean>;
  setAutoSettleReady: (v: boolean) => void;
  setAutoCancelled: (v: boolean) => void;
  onPlay: (s: ScoredStream, committed: boolean, skipP2pConfirm?: boolean, auto?: boolean) => void;
}): void {
  const {
    autoActive, rememberedHandledFirst, attempt, autoCandidates, resolving, autoAttemptIdx, autoSettleReady,
    pipelineDone, firstResultAt, isCached, p2pAutoConsent, preferredLangs, hasStrongAddon, isTorrentioStream,
    expectHostSource, hostSource, hint, before = null, setAutoExhausted,
    autoFiredRef, setAutoSettleReady, setAutoCancelled, onPlay,
  } = args;
  /** The place among the candidates: after those that were tried before the picker opened again. */
  const wanted = (attempt ?? 0) + autoAttemptIdx;
  const exactEpisode = (s: ScoredStream) => {
    if (!hint) return true;
    const { verdict } = judgeStream(s, hint);
    // The episodes of an anime are named in too many ways to insist.
    return verdict === "same" || verdict === "within" || (verdict === "unknown" && hint.entryEpisode != null);
  };
  /** What goes on from the episode before it, with nothing better to wait for. */
  const goesOn = (s: ScoredStream | undefined) =>
    !!s && (s.goesOn || (releaseDistance(s, before) <= 1 && (isCached(s) || !!s.url) && exactEpisode(s)));
  const highConfidenceSinceRef = useRef<number | null>(null);
  const [highConfidenceTick, setHighConfidenceTick] = useState(0);

  const [hostWaitElapsed, setHostWaitElapsed] = useState(false);
  useEffect(() => {
    if (!autoActive || !expectHostSource || hostSource || hostWaitElapsed) return;
    const t = window.setTimeout(() => setHostWaitElapsed(true), HOST_SOURCE_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [autoActive, expectHostSource, hostSource, hostWaitElapsed]);
  const waitingForHostSource = !!expectHostSource && !hostSource && !hostWaitElapsed;

  useEffect(() => {
    if (waitingForHostSource) return;
    if (!autoActive || autoFiredRef.current || pipelineDone || autoSettleReady) return;
    const top = autoCandidates[wanted === 1 && autoCandidates[0]?.goesOn ? 1 : 0];
    const langOk = preferredLangs.length === 0 || (top != null && streamMatchesLangs(top, preferredLangs));
    if (!top || !hasInstantMarker(top) || !isCached(top) || !langOk || !exactEpisode(top) || (hasStrongAddon && isTorrentioStream(top))) {
      highConfidenceSinceRef.current = null;
      return;
    }
    const t = window.setTimeout(() => setHighConfidenceTick((n) => n + 1), HIGH_CONFIDENCE_GRACE_MS + 20);
    return () => window.clearTimeout(t);
  }, [autoActive, wanted, resolving, pipelineDone, autoSettleReady, autoCandidates, isCached, preferredLangs, hasStrongAddon, isTorrentioStream, autoFiredRef, waitingForHostSource]);

  useEffect(() => {
    if (!autoActive || autoSettleReady || pipelineDone) return;
    if (firstResultAt == null) return;
    const hasCachedExact = autoCandidates.some((c) => isCached(c) && exactEpisode(c));
    const settleMs = hint && !hasCachedExact ? AUTO_SETTLE_PACK_MS : AUTO_SETTLE_MS;
    const elapsed = performance.now() - firstResultAt;
    const remaining = Math.max(0, settleMs - elapsed);
    const t = window.setTimeout(() => setAutoSettleReady(true), remaining);
    return () => window.clearTimeout(t);
  }, [autoActive, autoSettleReady, pipelineDone, firstResultAt, setAutoSettleReady, autoCandidates, isCached, hint]);

  useEffect(() => {
    if (!autoActive || autoFiredRef.current) return;
    if (rememberedHandledFirst) return;
    if (waitingForHostSource) return;
    const packTried = wanted > 0 && !!autoCandidates[0]?.goesOn;
    const top = autoCandidates[packTried ? 1 : 0];
    // After a pack that did not have it, the others are waited for as if it had not been asked.
    const isFirstAttempt = wanted === 0 || (packTried && wanted === 1);
    const langOk = preferredLangs.length === 0 || (top != null && streamMatchesLangs(top, preferredLangs));
    const highConfidenceTop =
      top != null && hasInstantMarker(top) && isCached(top) && langOk && exactEpisode(top) &&
      (!hasStrongAddon || !isTorrentioStream(top));
    if (isFirstAttempt && !pipelineDone && !(wanted === 0 && goesOn(top))) {
      if (highConfidenceTop) {
        const now = performance.now();
        if (highConfidenceSinceRef.current == null) highConfidenceSinceRef.current = now;
        if (now - highConfidenceSinceRef.current < HIGH_CONFIDENCE_GRACE_MS) return;
      } else {
        highConfidenceSinceRef.current = null;
        if (!autoSettleReady) return;
      }
    }
    if (autoCandidates.length === 0) return;
    if (resolving) return;
    if (packTried && wanted >= autoCandidates.length) {
      if (pipelineDone) setAutoExhausted(true);
      return;
    }
    const idx = Math.min(wanted, autoCandidates.length - 1);
    const pick = autoCandidates[idx];
    if (!pick) return;
    const pickInstant = pick.goesOn || isCached(pick) || !!pick.url || (p2pAutoConsent && engineP2pEligible(pick));
    if (!pickInstant) {
      if (pipelineDone) setAutoCancelled(true);
      return;
    }
    autoFiredRef.current = true;
    const p2pConsentPick =
      !isCached(pick) && !pick.url && (pick.goesOn || (p2pAutoConsent && engineP2pEligible(pick)));
    onPlay(pick, p2pConsentPick, p2pConsentPick, true);
  }, [autoActive, rememberedHandledFirst, wanted, autoCandidates, resolving, autoSettleReady, pipelineDone, isCached, preferredLangs, hasStrongAddon, isTorrentioStream, autoFiredRef, setAutoCancelled, onPlay, highConfidenceTick, waitingForHostSource]);
}
