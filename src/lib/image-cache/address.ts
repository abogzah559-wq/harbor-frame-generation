/**
 * The address under which the page draws a picture it has the bytes of. To make one,
 * the browser asks its own other process and waits for the answer, for 40 ms when that
 * is busy: a worker waits, and the page goes on. Until the worker is there, and where
 * there is none, the page does it.
 */
import { whenIdle } from "@/lib/when-idle";

let worker: Worker | null = null;
let count = 0;
const asked = new Map<number, { blob: Blob; give: (url: string) => void }>();
/** The addresses the worker made: only there can they be dropped. */
const its = new Set<string>();

function start(): void {
  const made = new Worker(new URL("./address.worker.ts", import.meta.url), { type: "module" });
  made.onmessage = ({ data }: MessageEvent<{ ready: true } | { id: number; url: string }>) => {
    if ("ready" in data) {
      worker = made;
      return;
    }
    its.add(data.url);
    asked.get(data.id)?.give(data.url);
    asked.delete(data.id);
  };
  made.onerror = () => {
    worker = null;
    for (const { blob, give } of asked.values()) give(URL.createObjectURL(blob));
    asked.clear();
  };
}
if (typeof Worker !== "undefined") whenIdle(start);

export function addressOf(blob: Blob): string | Promise<string> {
  if (!worker) return URL.createObjectURL(blob);
  const id = ++count;
  worker.postMessage({ id, blob });
  return new Promise((give) => asked.set(id, { blob, give }));
}

export function dropAddress(url: string): void {
  if (its.delete(url) && worker) worker.postMessage({ drop: url });
  else URL.revokeObjectURL(url);
}
