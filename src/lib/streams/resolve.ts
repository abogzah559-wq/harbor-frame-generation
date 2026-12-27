import { safeFetch as fetch } from "@/lib/safe-fetch";
import { dwarn } from "@/lib/debug";
import { hasUncachedMarker } from "./cached";
import { magnetFromHash, type DebridResult, type DebridStore, type DirectLink } from "@/lib/debrid/types";
import { lastEngineAddError, torrentEngineAdd, torrentEngineSelect } from "@/lib/torrent/local-engine";
import { fullDownloadEnabled, startFullDownload } from "@/lib/torrent/full-download";
import {
  directTorrentEnabled,
  engineP2pEligible,
  localTorrentAllowed,
  trackersFromSources,
} from "@/lib/torrent/stremio-stream";
import type { ParsedStream, ScoredStream } from "./types";
import { EPISODE_NOT_FOUND, isEpisodeHint, pickPackFile, type EpisodeHint } from "./episode-file";
import { judgeStream, logEpisode, streamFileName } from "./stream-episode";

export type ResolveResult =
  | { ok: true; data: DirectLink; via: string }
  | { ok: false; code: string; tried: Array<{ slug: string; code: string }>; webUrl?: string };

const ERROR_VIDEO_MAX_BYTES = 80 * 1024 * 1024;
const VIDEO_EXT_RE = /\.(mkv|mp4|avi|mov|m4v|webm|ts|m3u8|mpd|flv|wmv|m2ts|mpg|mpeg|ogv|3gp)(\?|#|$)/i;

async function probeIsWebPage(
  url: string,
  headers: Record<string, string> | undefined,
  signal: AbortSignal,
): Promise<boolean> {
  try {
    const ac = new AbortController();
    const onAbort = () => ac.abort();
    signal.addEventListener("abort", onAbort);
    const timer = setTimeout(() => ac.abort(), 3500);
    const res = await fetch(url, { method: "HEAD", headers: headers ?? {}, signal: ac.signal }).finally(() => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    });
    if (!res.ok) return false;
    const ct = res.headers.get("content-type") ?? "";
    return /^\s*(?:text\/html|application\/xhtml)/i.test(ct);
  } catch {
    return false;
  }
}

export async function resolveStream(
  stream: ParsedStream | ScoredStream,
  debrids: DebridStore[],
  signal: AbortSignal,
  userCommitted = false,
  forceP2p = false,
  asked?: EpisodeHint,
): Promise<ResolveResult> {
  const expectedSize = stream.size ?? null;
  const tried: Array<{ slug: string; code: string }> = [];
  const filename = streamFileName(stream);
  // Of a film as well: its name is a better guide in a pack than the place in the list.
  const hint: EpisodeHint = {
    ...(asked ?? { season: null, episode: null }),
    filename,
    filesize: stream.behaviorHints?.videoSize ?? null,
  };
  const log = (decision: string, data?: DirectLink) =>
    logEpisode(
      hint,
      {
        addon: stream.addonName,
        infoHash: stream.infoHash,
        fileIdx: data?.fileIdx ?? stream.fileIdx,
        name: data?.chosen?.name ?? filename,
      },
      decision,
    );
  const engine = async (): Promise<ResolveResult> => {
    const direct = await tryLocalEngine(stream, hint);
    if (direct && direct !== EPISODE_NOT_FOUND) {
      log(sayChoice(direct, "engine"), direct);
      return { ok: true, data: direct, via: "p2p" };
    }
    if (direct === EPISODE_NOT_FOUND) log("not in the pack, turned down");
    return { ok: false, code: direct ?? engineFailureCode(), tried };
  };

  if (forceP2p && stream.infoHash && engineP2pEligible(stream)) return engine();

  if (stream.url && stream.url !== "#") {
    const headers = stream.behaviorHints?.proxyHeaders?.request ?? stream.behaviorHints?.headers;
    const said = judgeStream(stream, hint);
    const wrong = said.verdict === "other" && !hint.byHand;
    if (!wrong && !stream.infoHash && !VIDEO_EXT_RE.test(stream.url)) {
      if (await probeIsWebPage(stream.url, headers, signal)) {
        return { ok: false, code: "web-page", tried: [], webUrl: stream.url };
      }
      if (signal.aborted) return { ok: false, code: "aborted", tried };
    }
    const data: DirectLink = {
      url: stream.url,
      filename: filename ?? undefined,
      episodes: said.episodes,
      filesize: stream.behaviorHints?.videoSize,
      headers,
      notWebReady: stream.behaviorHints?.notWebReady,
      subtitles: stream.subtitles?.map((s) => ({ url: s.url, lang: s.lang, id: s.id })),
    };
    const ok = !wrong && (await validateLink(data, expectedSize, headers, signal, false));
    if (ok) {
      log(said.verdict === "unknown" ? "the name does not say, taken" : said.verdict === "other" ? "by hand" : `taken${sayEpisodes(data)}`);
      return { ok: true, data, via: "direct" };
    }
    const code = wrong ? EPISODE_NOT_FOUND : "stub-or-error-video";
    log(wrong ? "another episode, turned down" : "not a real file, turned down");
    tried.push({ slug: "direct", code });
    if (debrids.length === 0 || !stream.infoHash) {
      return { ok: false, code, tried };
    }
  }
  if (stream.url === "#") {
    return { ok: false, code: "addon-not-configured", tried: [] };
  }
  if (stream.externalUrl) {
    return { ok: false, code: "external-url-only", tried: [] };
  }
  if (stream.ytId) {
    return { ok: false, code: "youtube-only", tried: [] };
  }
  if (stream.nzbUrl) {
    return { ok: false, code: "nzb-needs-external-player", tried: [] };
  }
  if (!stream.infoHash) {
    return { ok: false, code: "no-source", tried };
  }
  if (debrids.length === 0) return engine();
  const sorted = sortDebridsForStream(stream, debrids);
  if (!userCommitted) {
    const cachedMap = stream.cached ?? {};
    const libMap = (stream as { inLibrary?: Record<string, boolean> }).inLibrary ?? {};
    const anyCached = sorted.some((d) => cachedMap[d.slug] === true || libMap[d.slug] === true);
    if (!anyCached) {
      return { ok: false, code: "uncached-not-committed", tried };
    }
  }
  const cachedMap = stream.cached ?? {};
  const libMap = (stream as { inLibrary?: Record<string, boolean> }).inLibrary ?? {};
  const anyCached = sorted.some((d) => cachedMap[d.slug] === true || libMap[d.slug] === true);
  if (userCommitted && !anyCached && hasUncachedMarker(stream) && engineP2pEligible(stream)) {
    const direct = await engine();
    if (direct.ok || direct.code === EPISODE_NOT_FOUND) return direct;
  }
  const magnet = magnetFromHash(stream.infoHash);
  for (const d of sorted) {
    if (signal.aborted) {
      return { ok: false, code: "aborted", tried };
    }
    const r: DebridResult<DirectLink> = await d.playableUrl(magnet, stream.fileIdx, signal, hint);
    if (!r.ok) {
      tried.push({ slug: d.slug, code: r.code });
      if (r.code === "aborted") return { ok: false, code: "aborted", tried };
      if (r.code === EPISODE_NOT_FOUND) {
        // The same files everywhere.
        log(`not in the pack on ${d.slug}, turned down`);
        return { ok: false, code: r.code, tried };
      }
      continue;
    }
    const ok = await validateLink(r.data, sizeOf(r.data, filename) ?? expectedSize, r.data.headers, signal);
    if (ok) {
      log(sayChoice(r.data, d.slug), r.data);
      if (fullDownloadEnabled()) startFullDownload(stream.infoHash.toLowerCase(), r.data.url);
      return { ok: true, data: r.data, via: d.slug };
    }
    dwarn(`[resolve] ${d.slug} returned suspicious link (likely error/downloading video), trying next debrid`);
    tried.push({ slug: d.slug, code: "stub-or-error-video" });
  }
  const direct = await engine();
  if (direct.ok || direct.code === EPISODE_NOT_FOUND || directTorrentEnabled()) return direct;
  return { ok: false, code: tried[tried.length - 1]?.code ?? "all-debrids-failed", tried };
}

const sayEpisodes = (link: DirectLink) => ((link.episodes?.length ?? 0) > 1 ? `, holds ${link.episodes!.join(" and ")}` : "");
const sayChoice = (link: DirectLink, via: string) => `by ${link.chosen?.how ?? "the addon"} on ${via}${sayEpisodes(link)}`;

/** The size to expect of a file that is not the one the addon meant: as its own list has it. */
const sizeOf = (link: DirectLink, filename: string | null): number | null => {
  const base = (n: string) => n.split(/[\\/]/).pop()!.toLowerCase();
  if (!link.chosen?.size || (filename && base(filename) === base(link.chosen.name))) return null;
  return link.chosen.size;
};

async function validateLink(
  link: DirectLink,
  expectedSize: number | null,
  headers: Record<string, string> | undefined,
  signal: AbortSignal,
  allowNetwork = true,
): Promise<boolean> {
  if (link.filesize != null && link.filesize > 0) {
    if (link.filesize < ERROR_VIDEO_MAX_BYTES) {
      if (expectedSize == null || expectedSize > ERROR_VIDEO_MAX_BYTES) {
        return false;
      }
    }
    if (expectedSize != null && link.filesize < expectedSize * 0.4 && expectedSize > 100 * 1024 * 1024) {
      return false;
    }
    return true;
  }
  if (!allowNetwork) return true;
  try {
    const ac = new AbortController();
    const onAbort = () => ac.abort();
    signal.addEventListener("abort", onAbort);
    const timer = setTimeout(() => ac.abort(), 5000);
    const headRes = await fetch(link.url, {
      method: "HEAD",
      headers: headers ?? {},
      signal: ac.signal,
    }).finally(() => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    });
    if (!headRes.ok) return true;
    const lenStr = headRes.headers.get("content-length");
    if (!lenStr) return true;
    const len = parseInt(lenStr, 10);
    if (!Number.isFinite(len) || len <= 0) return true;
    if (len < ERROR_VIDEO_MAX_BYTES && (expectedSize == null || expectedSize > ERROR_VIDEO_MAX_BYTES)) {
      return false;
    }
    if (expectedSize != null && len < expectedSize * 0.4 && expectedSize > 100 * 1024 * 1024) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

function sortDebridsForStream(stream: ParsedStream | ScoredStream, debrids: DebridStore[]): DebridStore[] {
  return debrids.slice().sort((a, b) => {
    const aCached = stream.cached[a.slug] ? 1 : 0;
    const bCached = stream.cached[b.slug] ? 1 : 0;
    return bCached - aCached;
  });
}

export async function resolveViaDebrids(
  hash: string,
  fileIdx: number | undefined,
  cached: Record<string, boolean>,
  debrids: DebridStore[],
  signal: AbortSignal,
  userCommitted = false,
  inLibrary: Record<string, boolean> = {},
  hint?: EpisodeHint,
): Promise<ResolveResult> {
  if (!hash || debrids.length === 0) return { ok: false, code: "no-debrid-configured", tried: [] };
  const stream = { infoHash: hash, fileIdx, cached } as unknown as ScoredStream;
  const sorted = sortDebridsForStream(stream, debrids);
  if (!userCommitted && !sorted.some((d) => cached[d.slug] === true || inLibrary[d.slug] === true)) {
    return { ok: false, code: "uncached-not-committed", tried: [] };
  }
  const magnet = magnetFromHash(hash);
  const tried: Array<{ slug: string; code: string }> = [];
  for (const d of sorted) {
    if (signal.aborted) return { ok: false, code: "aborted", tried };
    const r: DebridResult<DirectLink> = await d.playableUrl(magnet, fileIdx, signal, hint);
    if (!r.ok) {
      tried.push({ slug: d.slug, code: r.code });
      if (r.code === "aborted") return { ok: false, code: "aborted", tried };
      continue;
    }
    const ok = await validateLink(r.data, r.data.chosen?.size ?? null, r.data.headers, signal);
    if (ok) {
      logEpisode(hint, { infoHash: hash, fileIdx: r.data.fileIdx ?? fileIdx, name: r.data.chosen?.name }, sayChoice(r.data, d.slug));
      if (fullDownloadEnabled()) startFullDownload(hash.toLowerCase(), r.data.url);
      return { ok: true, data: r.data, via: d.slug };
    }
    tried.push({ slug: d.slug, code: "stub-or-error-video" });
  }
  return { ok: false, code: tried[tried.length - 1]?.code ?? "all-debrids-failed", tried };
}


async function tryLocalEngine(
  stream: ParsedStream | ScoredStream,
  hint: EpisodeHint,
): Promise<DirectLink | typeof EPISODE_NOT_FOUND | null> {
  if (!stream.infoHash || !localTorrentAllowed()) return null;
  const addIdx = typeof stream.fileIdx === "number" && stream.fileIdx >= 0 ? stream.fileIdx : undefined;
  const added = await torrentEngineAdd(
    magnetFromHash(stream.infoHash),
    trackersFromSources(stream.sources),
    addIdx,
  );
  if (!added || added.files.length === 0) return null;
  const asked: EpisodeHint = isEpisodeHint(hint) ? hint : { ...hint, season: stream.season, episode: stream.episode };
  const at = added.files.findIndex((f) => f.idx === stream.fileIdx);
  const files = added.files.map((f) => ({ name: f.path ?? f.name, size: f.length }));
  const from = { fileIdx: at < 0 ? null : at, inOrder: true };
  let pick = isEpisodeHint(hint) || at < 0 ? pickPackFile(files, asked, from) : null;
  // A film is not looked for by numbers its own name may have.
  if (!pick && !isEpisodeHint(hint)) pick = pickPackFile(files, hint, from);
  if (!pick) return EPISODE_NOT_FOUND;
  const chosenIdx = added.files[pick.index].idx;
  await torrentEngineSelect(added.info_hash, chosenIdx);
  const engineUrl = `${added.stream_base}/${added.info_hash.toLowerCase()}/${chosenIdx}`;
  if (fullDownloadEnabled()) startFullDownload(added.info_hash.toLowerCase(), engineUrl);
  return {
    url: engineUrl,
    fileIdx: chosenIdx,
    filename: added.files[pick.index].name,
    filesize: added.files[pick.index].length,
    episodes: pick.episodes,
    chosen: pick.chosen,
    notWebReady: stream.behaviorHints?.notWebReady,
    subtitles: stream.subtitles?.map((s) => ({ url: s.url, lang: s.lang, id: s.id })),
  };
}

function engineFailureCode(): string {
  if (!localTorrentAllowed()) return "direct-torrent-disabled";
  const err = lastEngineAddError();
  if (err && /timed out|no peers/i.test(err)) return "engine-no-peers";
  return "engine-not-ready";
}
