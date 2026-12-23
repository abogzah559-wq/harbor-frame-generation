import { useRef } from "react";
import type { PlayerSource } from "@/lib/player/bridge";

/**
 * The file the player has open for `title`, or null until it is told to open
 * one: right after the next episode was chosen it still has the one before.
 */
export function useLoadedSource(title: string, source: PlayerSource | null): PlayerSource | null {
  const ref = useRef({ title, last: source, before: null as PlayerSource | null });
  if (ref.current.title !== title) ref.current = { title, last: source, before: ref.current.last };
  ref.current.last = source;
  return source === ref.current.before ? null : source;
}
