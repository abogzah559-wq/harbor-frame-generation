import type { PlayerStreamRef } from "@/lib/view";
import type { ScoredStream } from "./types";

/** Behind what the player was told of its source: too much for the history, needed for what comes next. */
export type PlayedSource = {
  stream: ScoredStream;
  /** Before it went through the proxy of this computer. */
  url: string;
  packFiles?: number;
};

const sources = new WeakMap<PlayerStreamRef, PlayedSource>();

export const rememberSource = (ref: PlayerStreamRef, source: PlayedSource): void => void sources.set(ref, source);

export const sourceBehind = (ref: PlayerStreamRef | null | undefined): PlayedSource | null => (ref ? (sources.get(ref) ?? null) : null);
