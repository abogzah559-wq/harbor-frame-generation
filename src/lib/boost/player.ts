/** Talking to mpv, for Boost. */
import { invoke } from "@tauri-apps/api/core";

export const mpvSet = (name: string, value: unknown) => invoke("mpv_set_property", { name, value });
export const mpvCmd = (cmd: unknown[]) => invoke("mpv_command", { cmd });

export const samePath = (v: string) => v.replace(/\\\\/g, "/").replace(/\\/g, "/").toLowerCase();

export async function mpvGet(name: string): Promise<string> {
  const v = await invoke("mpv_get_property", { name }).catch(() => "");
  return typeof v === "string" ? v : JSON.stringify(v ?? "");
}

export async function mpvNum(name: string): Promise<number> {
  const v = await invoke("mpv_get_property", { name }).catch(() => null);
  const n = typeof v === "number" ? v : Number(v ?? NaN);
  return Number.isFinite(n) ? n : NaN;
}

const quiet = window as { __harborBoostQuietUntil?: number };

/** A filter change can look like the end of the file: Harbor ignores that for
 *  a moment (see player/mpv.ts and use-auto-retry.ts). */
export function quietFor(ms: number) {
  quiet.__harborBoostQuietUntil = Date.now() + ms;
}

let last = { pos: 0, at: 0 };

export async function readPos(): Promise<number> {
  const n = await mpvNum("time-pos");
  return Number.isFinite(n) ? n : 0;
}

export function notePos(pos: number) {
  last = { pos, at: Date.now() };
}

/** Right before a filter change: silence end-file errors and jump back to
 *  where the viewer was if mpv restarts from the top. A position further on
 *  is the viewer's own seek and stays. */
export async function guardPosition() {
  const pos = await readPos();
  // The last known position only counts while it is fresh (same episode).
  const keep = pos > 0 ? pos : Date.now() - last.at < 4000 ? last.pos : 0;
  quietFor(15_000);
  if (keep < 5) return;
  for (const delay of [800, 2000, 4000, 7000]) {
    window.setTimeout(async () => {
      const now = await readPos();
      if (now + 8 < keep && now < delay / 500 + 3) {
        console.warn("[boost] restoring position", { now, keep });
        await mpvCmd(["seek", keep, "absolute", "exact"]).catch(() => {});
      }
    }, delay);
  }
}
