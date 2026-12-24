/**
 * What a press on a subtitle does. Only what goes through here is the viewer's
 * choice; whatever else selects a track, Arabic comes back.
 */
import type { PlayerBridge, TrackInfo } from "@/lib/player/bridge";
import type { PlayerSrc } from "@/lib/view";
import { readPlayerPrefs, writePlayerPrefs } from "@/lib/player-prefs";
import { holdSubs, sendSubsSignal } from "@/lib/subtitles/ai/state";
import { isArabicTrack, isOurTrack } from "@/lib/subtitles/ai/tracks";

/**
 * The subtitle from the page before the start. One that was only suggested
 * there steps back for automatic Arabic, unless it is Arabic itself.
 */
export function startChoice(src: PlayerSrc, auto: boolean): PlayerSrc["subtitlePreselect"] | null {
  const pre = src.subtitlePreselect;
  if (!pre || pre.byHand || !auto) return pre ?? null;
  return pre.url && isArabicTrack(pre) ? pre : null;
}

/** The viewer chose a subtitle, or none, for this title. */
export function chooseSubtitle(metaId: string, t: Partial<TrackInfo> | null | undefined): void {
  const ours = isOurTrack(t);
  if (!t) writePlayerPrefs(metaId, { subChoice: "off" });
  else if (ours) writePlayerPrefs(metaId, { subChoice: undefined });
  else if (isArabicTrack(t)) writePlayerPrefs(metaId, { subChoice: "ready" });
  else if (t.lang) writePlayerPrefs(metaId, { subLang: t.lang, subChoice: "own" });
  // A file without a language says nothing about the next episode, except that subtitles are wanted.
  else if (readPlayerPrefs(metaId)?.subChoice === "off") writePlayerPrefs(metaId, { subChoice: undefined });
  sendSubsSignal({ type: "picked", off: !t, ours, track: t ?? undefined });
}

/** A file or a search result the viewer adds is theirs from the moment it is loaded. */
export async function addOwnSubtitle(
  bridge: PlayerBridge | null,
  file: { url: string; lang?: string; title?: string },
  choose: (t: Partial<TrackInfo>) => unknown,
): Promise<boolean> {
  const release = holdSubs();
  try {
    const ok = (await bridge?.addSubtitle(file.url, file.lang, file.title, true)) === true;
    if (ok) await choose({ ...file, external: true });
    return ok;
  } finally {
    release();
  }
}
