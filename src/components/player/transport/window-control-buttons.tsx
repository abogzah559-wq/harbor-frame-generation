import { Copy, Minus, Square, X } from "lucide-react";
import { close, minimize, toggleMaximize, useMaximized } from "@/lib/window";

const IS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function WindowControlButtons({ t }: { t: (key: string) => string }) {
  const maxed = useMaximized();
  if (!IS_TAURI) return null;
  return (
    // The button that closes stands in the corner.
    <div className="pointer-events-auto flex shrink-0 items-center gap-1 in-data-[slot$=left]:flex-row-reverse">
      <button
        onClick={minimize}
        aria-label={t("chrome.minimize")}
        className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
      >
        <Minus size={18} strokeWidth={2} />
      </button>
      <button
        onClick={toggleMaximize}
        aria-label={maxed ? t("chrome.restore") : t("chrome.maximize")}
        className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
      >
        {maxed ? <Copy size={15} strokeWidth={2} /> : <Square size={15} strokeWidth={2} />}
      </button>
      <button
        onClick={close}
        aria-label={t("common.close")}
        className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
      >
        <X size={18} strokeWidth={2} />
      </button>
    </div>
  );
}
