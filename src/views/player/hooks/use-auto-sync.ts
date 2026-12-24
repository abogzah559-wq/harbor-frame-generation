import { useEffect, useRef, useState, type RefObject } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { PlayerBridge } from "@/lib/player/bridge";
import type { PlayerSnapshot, PlayerSource, TrackInfo } from "@/lib/player/bridge";
import type { Settings } from "@/lib/settings";
import { fetchAndParse, type SubCue } from "@/lib/subtitles/parser";
import { applySync } from "@/lib/subtitles/text-sync";
import { toSrt, toVtt } from "@/lib/subtitles/serialize";
import { isOurTrack } from "@/lib/subtitles/ai/tracks";
import { estimateSubtitleOffset, type AutoSyncResult } from "@/lib/subtitles/auto-sync";
import { t as tr } from "@/lib/i18n";

export type AutoSyncStatus = "idle" | "analyzing" | "synced" | "declined" | "error";

export function useAutoSync(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  loaded: PlayerSource | null;
  snap: PlayerSnapshot;
  engine: "html5" | "mpv";
  settings: Settings;
}) {
  const { bridgeRef, loaded, snap, engine, settings } = params;
  const [status, setStatus] = useState<AutoSyncStatus>("idle");
  const doneRef = useRef<{ file: PlayerSource; id: string } | null>(null);
  const selected = snap.subtitleTracks.find((t) => t.selected);
  // Our translation follows the timing of its source, corrected in its own session.
  const id = selected?.external && !isOurTrack(selected) && !isCorrected(selected) ? selected.id : null;
  const lang = selected?.lang;
  const longEnough = snap.durationSec >= 60;

  // The list of tracks is a new one whenever a track arrives, and the
  // measurement takes longer than that: only another choice may stop it.
  useEffect(() => {
    if (!settings.subtitleAutoSync || engine !== "mpv") return;
    if (!loaded || isLoopback(loaded.url)) return;
    if (!longEnough || id === null) return;
    const done = doneRef.current;
    if (done?.file === loaded && done.id === id) return;
    doneRef.current = { file: loaded, id };

    let cancelled = false;
    void (async () => {
      const b = bridgeRef.current;
      if (!b) return;
      const cues = await loadCues(b);
      if (cancelled || !cues || cues.length < 4) return;
      setStatus("analyzing");
      try {
        const result = await estimateSubtitleOffset({
          mediaUrl: loaded.url,
          headers: loaded.headers,
          cues: cues.map((c) => [c.start, c.end] as [number, number]),
          durationSec: snap.durationSec,
          infoHash: null,
        });
        if (cancelled) return;
        if (!result) {
          setStatus("declined");
          return;
        }
        await applyResult(b, cues, result, formatOf(b), lang);
        if (!cancelled) setStatus("synced");
      } catch (e) {
        console.warn("[auto-sync] failed", e);
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    settings.subtitleAutoSync,
    engine,
    loaded,
    id,
    lang,
    longEnough,
    bridgeRef,
  ]);

  return status;
}

export function isLoopback(url: string): boolean {
  return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])[:/]/i.test(url);
}

/** Written here, or by the viewer's own sync in the player. */
function isCorrected(t: TrackInfo): boolean {
  return /[\\/]harbor-subs[\\/](?:preview\.|(?:autosync|synced)-\d)/.test(t.externalFilename ?? "");
}

async function loadCues(b: PlayerBridge): Promise<SubCue[] | null> {
  const inline = b.getSelectedTrackCues();
  if (inline && inline.length > 0) return inline;
  const raw = b.getSelectedTrackUrl();
  if (!raw) return null;
  const readable = /^(https?|blob|data|tauri|asset):/i.test(raw) ? raw : safeConvert(raw);
  if (!readable) return null;
  try {
    return await fetchAndParse(readable);
  } catch {
    return null;
  }
}

function safeConvert(url: string): string | null {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    try {
      return convertFileSrc(url);
    } catch {
      return null;
    }
  }
  return null;
}

function formatOf(b: PlayerBridge): "srt" | "vtt" {
  const url = b.getSelectedTrackUrl() ?? "";
  return /\.vtt(\?|#|$)/i.test(url) ? "vtt" : "srt";
}

async function applyResult(
  b: PlayerBridge,
  cues: SubCue[],
  r: AutoSyncResult,
  fmt: "srt" | "vtt",
  lang: string | undefined,
) {
  if (Math.abs(r.offsetSec) < 0.25 && Math.abs(r.ratio - 1) < 0.003) return;
  const shift = (t: number) => r.offsetSec + (r.ratio - 1) * t;
  const finalCues = applySync(cues, shift, 0);
  const text = fmt === "vtt" ? toVtt(finalCues) : toSrt(finalCues);
  const pathMod = await import("@tauri-apps/api/path");
  const dir = await pathMod.join(await pathMod.tempDir(), "harbor-subs");
  const filePath = await pathMod.join(dir, `autosync-${Date.now()}.${fmt}`);
  await invoke("save_text_file", { path: filePath, contents: text });
  await b.addSubtitle(filePath, lang, `${tr("Synced")} (${fmt.toUpperCase()})`, true);
  b.setSubDelay(0);
}
