import { invoke } from "@tauri-apps/api/core";

/** The settings are also kept in a file, outside the browser's storage. */
export const hasSettingsFile = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export async function readSettingsFile(): Promise<string | null> {
  if (!hasSettingsFile) return null;
  try {
    return (await invoke<string | null>("settings_read")) ?? null;
  } catch {
    return null;
  }
}

export async function writeSettingsFile(content: string): Promise<void> {
  if (!hasSettingsFile) return;
  try {
    await invoke("settings_write", { content });
  } catch {}
}
