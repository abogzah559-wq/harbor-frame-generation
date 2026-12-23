import { invoke } from "@tauri-apps/api/core";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function setWebviewMemoryLow(low: boolean): void {
  if (!isTauri) return;
  void invoke("harbor_set_webview_memory_low", { low }).catch(() => {});
}

export function pulseWebviewMemoryLow(settleMs = 1500): void {
  if (!isTauri) return;
  setWebviewMemoryLow(true);
  window.setTimeout(() => setWebviewMemoryLow(false), settleMs);
}
