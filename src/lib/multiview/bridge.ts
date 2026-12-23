import { invoke } from "@tauri-apps/api/core";

export const MAX_SLOTS = 4;

export async function mvStopAll(): Promise<void> {
  await invoke("multiview_stop_all");
}
