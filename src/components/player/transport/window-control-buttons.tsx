import { WindowGlyph } from "@/chrome/window-glyph";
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
        title={t("chrome.minimize")}
        className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
      >
        <WindowGlyph name="minimize" />
      </button>
      <button
        onClick={toggleMaximize}
        aria-label={maxed ? t("chrome.restore") : t("chrome.maximize")}
        title={maxed ? t("chrome.restore") : t("chrome.maximize")}
        className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
      >
        <WindowGlyph name={maxed ? "restore" : "maximize"} />
      </button>
      <button
        onClick={close}
        aria-label={t("common.close")}
        title={t("common.close")}
        className="flex h-11 w-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
      >
        <WindowGlyph name="close" />
      </button>
    </div>
  );
}
