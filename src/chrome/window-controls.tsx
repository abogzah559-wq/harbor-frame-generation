import type { ComponentProps } from "react";
import { close, minimize, toggleMaximize, useMaximized } from "@/lib/window";
import { toggleWindowFullscreen } from "@/lib/fullscreen-state";
import { useWindowFullscreen } from "@/lib/use-window-fullscreen";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { WindowGlyph } from "./window-glyph";

const IS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Whether the window has Harbor's own buttons, and not a title bar of the system. */
export function useOwnWindowButtons(): boolean {
  const { settings } = useSettings();
  return IS_TAURI && !settings.useNativeTitleBar;
}

/** `bare` leaves out the round frames, like the buttons of the main top bar. The middle button
 *  fills the whole screen, or with `maximize` only what the taskbar leaves. It leaves the whole screen either way. */
export function WindowControls({
  bare = false,
  maximize = false,
  onClose = close,
}: {
  bare?: boolean;
  maximize?: boolean;
  onClose?: () => void;
}) {
  const shown = useOwnWindowButtons();
  const fullscreen = useWindowFullscreen();
  const maximized = useMaximized();
  const large = fullscreen || (maximize && maximized);
  const t = useT();
  if (!shown) return null;
  return (
    <div data-tauri-drag-region="false" className={`flex items-center ${bare ? "gap-1" : "gap-2"}`}>
      <Ctl bare={bare} glyph="minimize" label={t("chrome.minimize")} onClick={minimize} />
      <Ctl
        bare={bare}
        glyph={large ? "restore" : "maximize"}
        label={large ? t("chrome.restore") : t("chrome.maximize")}
        onClick={() => void (maximize && !fullscreen ? toggleMaximize() : toggleWindowFullscreen())}
      />
      <Ctl bare={bare} glyph="close" label={t("common.close")} onClick={onClose} danger />
    </div>
  );
}

function Ctl({
  label,
  onClick,
  danger,
  bare,
  glyph,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  bare: boolean;
  glyph: ComponentProps<typeof WindowGlyph>["name"];
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      data-tauri-drag-region="false"
      className={`flex items-center justify-center rounded-full transition-colors ${
        bare
          ? `harbor-win-control harbor-win-solid h-10 w-11 text-ink ${danger ? "harbor-win-close" : ""}`
          : "h-9 w-9 bg-elevated/85 text-ink-muted ring-1 ring-edge-soft/60 hover:text-ink"
      } ${danger ? "hover:bg-danger hover:text-white" : "hover:bg-raised"}`}
    >
      <WindowGlyph name={glyph} size={bare ? 18 : 16} />
    </button>
  );
}
