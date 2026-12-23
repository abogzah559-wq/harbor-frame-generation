/** Files of one episode: what was translated, and the subtitle the player loads. */
import { invoke } from "@tauri-apps/api/core";
import { toSrt } from "../serialize";
import type { ArabicCue, Saved } from "./engine";
import { withDirectionMarks } from "./lines";
import { hashText } from "./models";

export function episodeFile(metaId: string, season?: number, episode?: number): string {
  const id = `${metaId}|${season ?? ""}|${episode ?? ""}`;
  return `ar-${hashText(id)}-${id.replace(/[^a-z0-9]+/gi, "-").slice(0, 60)}`;
}

export function readSaved(text: string | null): Saved | null {
  try {
    const s = JSON.parse(text ?? "null") as Saved | null;
    return s?.v === 1 && s.lines ? s : null;
  } catch {
    return null;
  }
}

/** The last write: the next session reads what the one before is still saving. */
let saving: Promise<unknown> = Promise.resolve();

export async function loadSaved(name: string): Promise<Saved | null> {
  await saving;
  return readSaved(await invoke<string | null>("subtitle_cache_read", { name: `${name}.json` }).catch(() => null));
}

export async function writeSaved(name: string, data: Saved): Promise<void> {
  const contents = JSON.stringify(data);
  saving = saving.then(() => invoke("subtitle_cache_write", { name: `${name}.json`, contents })).catch(() => {});
  await saving;
}

/** The full path of the written subtitle, or null. */
export async function writeSubtitle(name: string, cues: ArabicCue[]): Promise<string | null> {
  const contents = toSrt(cues.map((c) => ({ ...c, text: withDirectionMarks(c.text) })));
  return invoke<string>("subtitle_cache_write", { name: `${name}.srt`, contents }).catch(() => null);
}

/** Runs `job` at most once per `ms`, always with the latest call. */
export function throttle<T>(ms: number, job: (v: T) => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last: { v: T } | null = null;
  const run = () => {
    timer = null;
    const v = last;
    last = null;
    if (v) job(v.v);
  };
  return {
    call(v: T) {
      last = { v };
      timer ??= setTimeout(run, ms);
    },
    flush() {
      if (timer) clearTimeout(timer);
      run();
    },
  };
}
