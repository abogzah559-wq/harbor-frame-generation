import { useMemo } from "react";
import { isStreamDead } from "@/lib/dead-streams";
import { engineP2pEligible } from "@/lib/torrent/stremio-stream";
import type { ScoredStream } from "@/lib/streams/types";
import { streamMatchesEntry, streamMatchesSource, type PlaybackEntry } from "@/lib/playback-history";
import type { SourceDescriptor } from "@/lib/together/protocol";
import { buildMatchScores } from "@/lib/together/source-match";
import { hostSourceStream } from "@/lib/together/host-stream";
import type { EpisodeHint } from "@/lib/streams/episode-file";
import type { PlayedEpisode } from "@/lib/streams/episode-identity";
import { packGoesOn, releaseDistance } from "@/lib/streams/same-release";
import { judgeStream } from "@/lib/streams/stream-episode";
import { hasInstantMarker, isWatchHub, needsDownload, streamMatchesLangs } from "./picker-utils";

const RES_PREF: Record<string, number> = { "1080p": 0, "720p": 1, "480p": 2, "4K": 3, SD: 4 };
const LIKELY_PACK_BYTES = 12 * 1024 * 1024 * 1024;

export function useAutoCandidates(args: {
  filteredPicker: { all: ScoredStream[]; primary: ScoredStream | null } | null;
  previousPlayback: PlaybackEntry | null;
  sourceEntry: PlaybackEntry | null;
  isCached: (s: ScoredStream) => boolean;
  addons: Array<{ manifest?: { id?: string } }> | null;
  hasStrongAddon: boolean;
  isTorrentioStream: (s: ScoredStream) => boolean;
  preferredLangs: string[];
  hostSource?: SourceDescriptor | null;
  prefer1080?: boolean;
  preferPacks?: boolean;
  /** The episode that is asked for. */
  hint?: EpisodeHint;
  /** What played the episode before, when this one follows it. */
  before?: PlayedEpisode | null;
  /** The viewer wants the whole season from `sourceEntry`. */
  sourceLocked?: boolean;
}): ScoredStream[] {
  const { filteredPicker, previousPlayback, sourceEntry, isCached, addons, hasStrongAddon, isTorrentioStream, preferredLangs, hostSource, prefer1080, preferPacks, hint, before = null, sourceLocked } = args;
  return useMemo(() => {
    const hostFallback = (): ScoredStream[] => {
      if (!hostSource) return [];
      const hs = hostSourceStream(hostSource);
      return hs ? [hs] : [];
    };
    // The pack that plays holds the next episode too, and needs no answer from an addon.
    const pack = hostSource ? null : packGoesOn(before);
    if (!filteredPicker) return pack && !isStreamDead(pack) ? [pack] : hostFallback();
    const key = (s: ScoredStream) =>
      s.goesOn ? `pack:${s.infoHash}` : (s.url ?? s.infoHash ?? `${s.addonId}:${s.title ?? ""}`);
    const verdicts = new Map(filteredPicker.all.map((s) => [s, judgeStream(s, hint).verdict]));
    const episodeConflict = (s: ScoredStream) => verdicts.get(s) === "other";
    const episodeExact = (s: ScoredStream) => verdicts.get(s) === "same" || verdicts.get(s) === "within";
    const instantTier = (s: ScoredStream) => {
      if (!isCached(s)) return 3;
      return verdicts.get(s) === "same" ? 0 : verdicts.get(s) === "within" ? 1 : 2;
    };
    const isLikelyPack = (s: ScoredStream) => {
      if (!hint) return false;
      if (s.seasonPack) return true;
      if (episodeExact(s)) return false;
      return s.size != null && s.size > LIKELY_PACK_BYTES;
    };
    const addonRank = new Map<string, number>();
    (addons ?? []).forEach((a, i) => {
      if (a.manifest?.id) addonRank.set(a.manifest.id, i);
    });
    const matchScores = hostSource ? buildMatchScores(filteredPicker.all, hostSource) : null;
    const previousMatch = previousPlayback
      ? filteredPicker.all.find((s) => streamMatchesEntry(s, previousPlayback)) ?? null
      : null;
    const sorted = filteredPicker.all.slice().sort((a, b) => {
      if (matchScores) {
        const dm = (matchScores.get(b) ?? 0) - (matchScores.get(a) ?? 0);
        if (dm !== 0) return dm;
      }
      const aw = isWatchHub(a) ? 1 : 0;
      const bw = isWatchHub(b) ? 1 : 0;
      if (aw !== bw) return aw - bw;
      const ai0 = instantTier(a);
      const bi0 = instantTier(b);
      if (ai0 !== bi0) return ai0 - bi0;
      const ap = isLikelyPack(a) ? 1 : 0;
      const bp = isLikelyPack(b) ? 1 : 0;
      if (ap !== bp) return preferPacks ? bp - ap : ap - bp;
      const ad = needsDownload(a) ? 1 : 0;
      const bd = needsDownload(b) ? 1 : 0;
      if (ad !== bd) return ad - bd;
      if (prefer1080) {
        const dr = (RES_PREF[a.resolution] ?? 5) - (RES_PREF[b.resolution] ?? 5);
        if (dr !== 0) return dr;
      }
      if (hasStrongAddon) {
        const at = isTorrentioStream(a) ? 1 : 0;
        const bt = isTorrentioStream(b) ? 1 : 0;
        if (at !== bt) return at - bt;
      }
      if (preferredLangs.length > 0) {
        const al = streamMatchesLangs(a, preferredLangs) ? 0 : 1;
        const bl = streamMatchesLangs(b, preferredLangs) ? 0 : 1;
        if (al !== bl) return al - bl;
      }
      const ar = addonRank.get(a.addonId) ?? 9999;
      const br = addonRank.get(b.addonId) ?? 9999;
      if (ar !== br) return ar - br;
      const ai = hasInstantMarker(a) ? 1 : 0;
      const bi = hasInstantMarker(b) ? 1 : 0;
      if (ai !== bi) return bi - ai;
      return 0;
    });
    const out: ScoredStream[] = [];
    const seen = new Set<string>();
    const push = (s: ScoredStream | null | undefined) => {
      if (!s) return;
      if (isStreamDead(s)) return;
      if (isWatchHub(s)) return;
      if (episodeConflict(s)) return;
      if (!s.goesOn && !isCached(s) && !s.url && !engineP2pEligible(s)) return;
      const k = key(s);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(s);
    };
     const sourceMatch =
      sourceEntry ? filteredPicker.all.find((s) => streamMatchesSource(s, sourceEntry)) ?? null : null;
    const instantPlayable = (s: ScoredStream | null) => !!s && (isCached(s) || !!s.url);
    if (!matchScores) {
      // It was tried before the addons answered: it keeps its place, or the one after it is missed.
      if (pack) push(pack);
      if (sourceLocked && instantPlayable(sourceMatch)) push(sourceMatch);
      // Another release may count its episodes another way: the one that plays comes first.
      const near = before ? sorted.filter((s) => instantPlayable(s) && releaseDistance(s, before) < 3) : [];
      near.sort((a, b) => releaseDistance(a, before) - releaseDistance(b, before));
      for (const s of near) push(s);
      if (instantPlayable(sourceMatch)) push(sourceMatch);
      if (instantPlayable(previousMatch)) push(previousMatch);
    }
    for (const s of sorted) push(s);
    if (out.length > 0) return out;
    const synthetic = hostFallback();
    if (synthetic.length > 0) return synthetic;
    if (hostSource) {
      const ownBest = sorted.find(
        (s) => !isStreamDead(s) && !isWatchHub(s) && !episodeConflict(s),
      );
      if (ownBest) return [ownBest];
    }
    return [];
  }, [filteredPicker, previousPlayback, sourceEntry, isCached, addons, hasStrongAddon, isTorrentioStream, preferredLangs, hostSource, prefer1080, preferPacks, hint, before, sourceLocked]);
}
