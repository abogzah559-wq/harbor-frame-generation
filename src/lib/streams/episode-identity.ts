import type { PlayerStreamRef } from "@/lib/view";
import type { ScoredStream } from "./types";

/** What tells one file from another, as much of it as is known. */
export type FileIdentity = {
  infoHash?: string | null;
  fileIdx?: number | null;
  /** In the list of the pack, with its folders where they are known. */
  name?: string | null;
  size?: number | null;
  url?: string | null;
  /** From the player, once it is open. */
  bytes?: number | null;
  durationSec?: number | null;
};

const SECRET = /^(?:.*(?:token|signature|secret)|(?:api_?)?key|sig|auth|expires?|exp|ts|st|ip|nonce|policy|hdnts|key-pair-id|x-amz-.*)$/i;

/** The address without what is new in it every time. */
export function plainUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const kept = [...u.searchParams].filter(([k]) => !SECRET.test(k)).sort((a, b) => a[0].localeCompare(b[0]));
    return `${u.host}${u.pathname}?${kept.map(([k, v]) => `${k}=${v}`).join("&")}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

export const identityOf = (ref: PlayerStreamRef | null | undefined, url: string | null | undefined): FileIdentity => ({
  infoHash: ref?.infoHash?.toLowerCase() ?? null,
  fileIdx: ref?.fileIdx ?? null,
  name: ref?.fileName ?? null,
  size: ref?.fileSize ?? null,
  url: plainUrl(url),
});

const base = (name: string) => name.split(/[\\/]/).pop()!.toLowerCase();

/** Whether two files are one: true and false only when that is sure, else null. */
export function sameFile(a: FileIdentity, b: FileIdentity): boolean | null {
  if (a.infoHash && b.infoHash) {
    if (a.infoHash === b.infoHash) {
      if (a.name && b.name) {
        if (a.name !== b.name && base(a.name) !== base(b.name)) return false;
        if (a.name === b.name) return true;
      }
      if (a.fileIdx != null && b.fileIdx != null) return a.fileIdx === b.fileIdx;
    }
  }
  // Even a link that is made anew every time leads to a file of so many bytes and so long.
  if (a.bytes && b.bytes) {
    if (a.bytes !== b.bytes) return false;
    if (a.durationSec && b.durationSec) return Math.abs(a.durationSec - b.durationSec) < 0.1;
  }
  if (a.url && b.url && a.url === b.url) return true;
  if (a.name && b.name && a.size && b.size) return base(a.name) === base(b.name) && a.size === b.size;
  return null;
}

/** The episode that played last, and in which file. */
export type PlayedEpisode = {
  metaId: string;
  season: number;
  episode: number;
  /** More than one for a double. */
  covers: number[];
  file: FileIdentity;
  ref: PlayerStreamRef | null;
  /** In the link, where a source has no hash of its own. */
  hash?: string | null;
  /** The source itself, and how many videos its pack holds. */
  stream?: ScoredStream | null;
  packFiles?: number;
};

let last: PlayedEpisode | null = null;

export const lastPlayedEpisode = (): PlayedEpisode | null => last;

export function rememberPlayedEpisode(played: PlayedEpisode | null): void {
  last = played;
}

/** What the player learns of the file that is remembered. */
export function learnPlayedFile(metaId: string, season: number, episode: number, file: Pick<FileIdentity, "bytes" | "durationSec">): void {
  if (last?.metaId === metaId && last.season === season && last.episode === episode) last = { ...last, file: { ...last.file, ...file } };
}

/**
 * The file that is about to play for this episode is the one that played for another:
 * whatever it is, it is not both, unless it says that it holds both.
 */
export function isFileOfAnother(
  at: { metaId: string; season: number; episode: number },
  file: FileIdentity,
  before: PlayedEpisode | null = last,
): boolean {
  if (!before || before.metaId !== at.metaId) return false;
  if (before.season === at.season && (before.episode === at.episode || before.covers.includes(at.episode))) return false;
  return sameFile(before.file, file) === true;
}
