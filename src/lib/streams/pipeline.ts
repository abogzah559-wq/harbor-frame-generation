import type { Addon } from "@/lib/addons";
import { dlog } from "@/lib/debug";
import type { DebridSlug, DebridStore } from "@/lib/debrid/types";
import { fetchAddonStreams, type StreamRequest } from "./addons";
import { enhanceAnimeStreams } from "./anitomy";
import { hasUncachedMarker } from "./cached";
import { fetchLibraryStreams, type LibraryQuery } from "./library";
import { splitMessages, type AddonNotice } from "./notices";
import { parseStream } from "./parser";
import { applyTrust, type Rejection, type TrustOptions } from "./trust";
import { computeCorpusStats, playsAtOnce, rankAndPick, scoreStream, type ScoreOptions } from "./scoring";
import { spanishLast } from "./spanish-last";
import type { ParsedStream, RankedPicker, Stream } from "./types";

const PREFER_AAC = typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);

const GIB = 1024 ** 3;

/** P2P sources with fewer seeders than this stall and buffer, so they are hidden. */
const MIN_P2P_SEEDERS = 3;

function isCachedAnywhere(p: ParsedStream): boolean {
  return Object.values(p.cached).some(Boolean);
}

/** Something the player can actually open: a torrent, a direct link or a
 *  local file. Rows that only link out (YouTube, recommendations, ratings, a web
 *  page, a "stremio://" title link) are not sources. */
function isPlayableKind(p: ParsedStream): boolean {
  if (p.infoHash) return true;
  if (p.url && p.url !== "#" && !/^stremio:/i.test(p.url)) return true;
  return false;
}

/**
 * Leaves out links an addon made with a subscription that ended: they open
 * nothing. Must run before our own cache check adds services to the marks.
 */
export function dropStopped(parsed: ParsedStream[], stopped: DebridSlug[] = []): ParsedStream[] {
  if (stopped.length === 0) return parsed;
  return parsed.filter((p) => {
    const named = Object.keys(p.cached) as DebridSlug[];
    return !p.url || named.length === 0 || named.some((s) => !stopped.includes(s));
  });
}

type ReadOptions = Pick<PipelineInput, "debrids" | "stoppedDebrids" | "keepReported">;

/**
 * The rows that can be sources, and what the addons said about missing ones.
 * An addon whose key for a service is refused has no working links of it. When
 * the service itself accepts the viewer's own key, that is all it means; without
 * such a key it is the best answer there is, for the links of every addon.
 */
export function readRows(rows: Stream[], { debrids, stoppedDebrids = [], keepReported }: ReadOptions): { videos: ParsedStream[]; notices: AddonNotice[]; hidden: number } {
  const { videos, notices } = splitMessages(rows.map(parseStream));
  const hides = (n: AddonNotice, v: ParsedStream) =>
    n.service != null &&
    n.reason !== "error" &&
    ((v.addonUrl ?? v.addonId) === n.addonId || (!keepReported && !debrids.some((d) => d.slug === n.service))) &&
    dropStopped([v], [n.service]).length === 0;
  const running = keepReported ? videos : dropStopped(videos, stoppedDebrids);
  return {
    videos: running.filter((v) => !notices.some((n) => hides(n, v))),
    notices: notices.map((n) => ({ ...n, hides: running.filter((v) => hides(n, v)).length })),
    hidden: videos.length - running.length,
  };
}

/**
 * Hides sources that will not play smoothly: debrid links that still need a
 * download (they never start), and torrents with almost no seeders. If that
 * would leave nothing, everything is kept so the user still has a choice.
 */
export function pruneUnplayable(parsed: ParsedStream[]): ParsedStream[] {
  // Rows that only link out are never playable, so they go even if nothing else is left.
  parsed = parsed.filter(isPlayableKind);
  const kept = parsed.filter((p) => {
    if (isCachedAnywhere(p)) return true;
    const p2pOnly = !!p.infoHash && !p.url;
    // Debrid links (they carry a url) that still need downloading on the
    // debrid side. Plain torrents can use the same icons, so they are left alone.
    if (!p2pOnly && p.url && hasUncachedMarker(p)) return false;
    if (p2pOnly && p.seeders != null && p.seeders < MIN_P2P_SEEDERS) return false;
    return true;
  });
  return kept.length > 0 ? kept : parsed;
}
const RESCUABLE_REASON_RX = /^(fresh-cinema-fake|new-release-stub)/;

function rescueCorroboratedLeaks(rejected: Rejection[], trust: TrustOptions): Set<ParsedStream> {
  const rd = trust.releaseDate ? new Date(trust.releaseDate) : null;
  if (!rd || Number.isNaN(rd.getTime())) return new Set();
  const days = (Date.now() - rd.getTime()) / 86_400_000;
  if (!(days > -90 && days < 60)) return new Set();
  const minSize = (res: string) => (res === "4K" ? 2.5 * GIB : GIB);
  const candidates = rejected.filter(
    (r) =>
      RESCUABLE_REASON_RX.test(r.reason) &&
      (r.stream.resolution === "1080p" || r.stream.resolution === "4K") &&
      r.stream.size != null &&
      r.stream.size >= minSize(r.stream.resolution),
  );
  const clusters = new Map<string, ParsedStream[]>();
  for (const r of candidates) {
    const bucket = Math.round((r.stream.size! / GIB) * 4) / 4;
    const key = `${r.stream.resolution}|${bucket}`;
    const arr = clusters.get(key);
    if (arr) arr.push(r.stream);
    else clusters.set(key, [r.stream]);
  }
  const rescued = new Set<ParsedStream>();
  for (const streams of clusters.values()) {
    const groups = new Set(streams.map((s) => s.releaseGroupNormalized).filter(Boolean));
    if (streams.length >= 3 || groups.size >= 2) {
      for (const s of streams) rescued.add(s);
    }
  }
  return rescued;
}

function finalizeWithRescue(
  picker: RankedPicker,
  rejected: Rejection[],
  trust: TrustOptions,
  score: ScoreOptions,
): { picker: RankedPicker; rejected: Rejection[] } {
  const rescued = rescueCorroboratedLeaks(rejected, trust);
  if (rescued.size === 0) return { picker, rejected };
  const keep: ParsedStream[] = [...picker.all, ...rescued];
  const corpus = computeCorpusStats(keep, score);
  const scored = keep.map((s) => scoreStream(s, score, corpus));
  const newPicker = rankAndPick(scored, score.activeDebrids, PREFER_AAC, score.respectAddonOrder === true);
  dlog(`[pipeline] early-leak rescue: restored ${rescued.size} corroborated high-res stream(s)`);
  return { picker: newPicker, rejected: rejected.filter((r) => !rescued.has(r.stream)) };
}

export type PipelineInput = {
  request: StreamRequest;
  query: LibraryQuery;
  addons: Addon[];
  debrids: DebridStore[];
  /** Services whose subscription ended; their links are left out. */
  stoppedDebrids?: DebridSlug[];
  /** Keeps the links of a service although an addon said that its key is refused. */
  keepReported?: boolean;
  trust?: TrustOptions;
  score: ScoreOptions;
  /** ISO code of the language the title was made in, when it is known. */
  originalLanguage?: string;
  isAnime?: boolean;
  presetStreams?: Stream[];
};

export type PipelineResult = {
  picker: RankedPicker;
  rejected: Rejection[];
  raw: { addon: Stream[]; library: Stream[] };
  notices: AddonNotice[];
  /** links of an ended subscription that were left out */
  hidden: number;
  /** not one of the addons answered */
  unreached?: boolean;
};

export async function runPipeline(
  input: PipelineInput,
  signal: AbortSignal,
  onProgress?: (partial: PipelineResult) => void,
): Promise<PipelineResult> {
  let library: Stream[] = [];
  let lastPartialAt = 0;
  const settle = (picker: RankedPicker) =>
    spanishLast(
      picker,
      { wanted: [...(input.score.preferredLanguages ?? []), ...(input.trust?.preferredAudioLangs ?? [])], originalLanguage: input.originalLanguage },
      (s) => playsAtOnce(s, input.score.activeDebrids),
    );

  const buildPartial = (addonStreams: Stream[]): PipelineResult => {
    const merged = mergeAndDedupe(library, addonStreams);
    const { videos, notices, hidden } = readRows(merged, input);
    const parsed = pruneUnplayable(videos);
    const { keep, rejected } = applyTrust(parsed, input.trust ?? {});
    const corpus = computeCorpusStats(keep, input.score);
    const scored = keep.map((s) => scoreStream(s, input.score, corpus));
    const picker = rankAndPick(scored, input.score.activeDebrids, PREFER_AAC, input.score.respectAddonOrder === true);
    const fin = finalizeWithRescue(picker, rejected, input.trust ?? {}, input.score);
    return { picker: settle(fin.picker), rejected: fin.rejected, raw: { addon: addonStreams, library }, notices, hidden };
  };

  const emitPartial = (addonStreams: Stream[]) => {
    if (!onProgress || signal.aborted) return;
    const now = performance.now();
    if (now - lastPartialAt < 250) return;
    lastPartialAt = now;
    try {
      onProgress(buildPartial(addonStreams));
    } catch {
      /* swallow */
    }
  };

  const presets = input.presetStreams ?? [];
  const [librarySettled, addonSettled] = await Promise.allSettled([
    fetchLibraryStreams(input.debrids, input.query, signal).then((s) => {
      library = s;
      return s;
    }),
    presets.length > 0
      ? Promise.resolve({ streams: presets, unreached: false })
      : fetchAddonStreams(input.addons, input.request, signal, emitPartial),
  ]);
  if (librarySettled.status === "fulfilled") library = librarySettled.value;
  const { streams: addonStreams, unreached } =
    addonSettled.status === "fulfilled" ? addonSettled.value : { streams: [], unreached: true };
  const merged = mergeAndDedupe(library, addonStreams);

  const { videos, notices, hidden } = readRows(merged, input);
  let parsed = videos;

  if (input.isAnime) {
    await enhanceAnimeStreams(parsed);
  }

  const hashes = [
    ...new Set(
      parsed
        .map((p) => p.infoHash)
        .filter((h): h is string => Boolean(h))
        .map((h) => h.toLowerCase()),
    ),
  ];
  if (hashes.length > 0 && input.debrids.length > 0 && !signal.aborted) {
    dlog(`[pipeline] ${parsed.length} parsed streams · ${hashes.length} unique hashes · debrids: ${input.debrids.map((d) => d.name).join(", ")}`);
    const [cacheResults, libraryResults] = await Promise.all([
      Promise.allSettled(input.debrids.map((d) => d.cacheCheck(hashes, signal))),
      Promise.allSettled(input.debrids.map((d) => d.listLibrary(signal))),
    ]);
    for (let i = 0; i < input.debrids.length; i++) {
      const r = cacheResults[i];
      if (r.status !== "fulfilled" || !r.value.ok) continue;
      const slug = input.debrids[i].slug;
      let hits = 0;
      for (const p of parsed) {
        if (!p.infoHash) continue;
        if (r.value.data[p.infoHash.toLowerCase()]) {
          p.cached[slug] = true;
          hits++;
        }
      }
      dlog(`[pipeline] cacheCheck on ${input.debrids[i].name}: ${hits} streams flagged cached`);
    }

    for (let i = 0; i < input.debrids.length; i++) {
      const r = libraryResults[i];
      if (r.status !== "fulfilled" || !r.value.ok) continue;
      const slug = input.debrids[i].slug;
      const libHashes = new Set(r.value.data.map((e) => e.hash.toLowerCase()).filter(Boolean));
      let hits = 0;
      for (const p of parsed) {
        if (!p.infoHash) continue;
        if (libHashes.has(p.infoHash.toLowerCase())) {
          if (!p.cached[slug]) hits++;
          p.cached[slug] = true;
          p.inLibrary[slug] = true;
        }
      }
      dlog(`[pipeline] listLibrary cross-check on ${input.debrids[i].name}: ${hits} extra streams flagged cached (lib has ${libHashes.size} hashes)`);
    }

    const totalCached = parsed.filter((p) => Object.values(p.cached).some(Boolean)).length;
    dlog(`[pipeline] final: ${totalCached}/${parsed.length} streams marked cached`);
  }

  parsed = pruneUnplayable(parsed);
  const core = await runCorePipeline(parsed, input.trust ?? {}, input.score);
  if (core) {
    if (core.rejected.length > 0) {
      const byReason = new Map<string, number>();
      for (const r of core.rejected) {
        const k = r.reason.split(":")[0];
        byReason.set(k, (byReason.get(k) ?? 0) + 1);
      }
      const summary = [...byReason.entries()].map(([k, n]) => `${k}=${n}`).join(", ");
      dlog(`[pipeline] (core) trust kept ${core.picker.all.length}/${parsed.length} · rejected: ${summary}`);
    }
    const fin = finalizeWithRescue(core.picker, core.rejected, input.trust ?? {}, input.score);
    return { picker: settle(fin.picker), rejected: fin.rejected, raw: { addon: addonStreams, library }, notices, hidden, unreached };
  }
  const { keep, rejected } = applyTrust(parsed, input.trust ?? {});
  if (rejected.length > 0) {
    const byReason = new Map<string, number>();
    for (const r of rejected) {
      const k = r.reason.split(":")[0];
      byReason.set(k, (byReason.get(k) ?? 0) + 1);
    }
    const summary = [...byReason.entries()].map(([k, n]) => `${k}=${n}`).join(", ");
    dlog(`[pipeline] trust kept ${keep.length}/${parsed.length} · rejected: ${summary}`);
    for (const r of rejected.slice(0, 6)) {
      dlog(`[pipeline]   reject ${r.reason} :: ${r.stream.parsedTitle ?? r.stream.title ?? r.stream.name ?? "?"}`);
    }
  }
  const corpus = computeCorpusStats(keep, input.score);
  const scored = keep.map((s) => scoreStream(s, input.score, corpus));
  const picker = rankAndPick(scored, input.score.activeDebrids, PREFER_AAC, input.score.respectAddonOrder === true);
  const fin = finalizeWithRescue(picker, rejected, input.trust ?? {}, input.score);
  return { picker: settle(fin.picker), rejected: fin.rejected, raw: { addon: addonStreams, library }, notices, hidden, unreached };
}

async function runCorePipeline(
  parsed: ReturnType<typeof parseStream>[],
  trustOpts: TrustOptions,
  scoreOpts: ScoreOptions,
): Promise<{ picker: RankedPicker; rejected: Rejection[] } | null> {
  const isTauri = typeof window !== "undefined" && ("__TAURI__" in window || "__TAURI_INTERNALS__" in window);
  if (!isTauri) return null;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const result = (await invoke("streams_run_pipeline", {
      streams: parsed,
      trustOpts,
      scoreOpts,
    })) as { picker: RankedPicker; rejected: Rejection[] };
    return result;
  } catch (e) {
    dlog(`[pipeline] core pipeline failed, falling back to JS: ${e}`);
    return null;
  }
}

function mergeAndDedupe(library: Stream[], addons: Stream[]): Stream[] {
  const out: Stream[] = [];
  for (const s of library) {
    out.push({ ...s, contributors: [{ id: s.addonId, name: s.addonName }] });
  }
  for (const s of addons) {
    out.push({ ...s, contributors: [{ id: s.addonId, name: s.addonName }] });
  }
  return out;
}
