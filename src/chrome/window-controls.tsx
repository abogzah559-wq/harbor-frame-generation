import type { ReactNode } from "react";
import { close, minimize, toggleMaximize, useMaximized } from "@/lib/window";
import { toggleWindowFullscreen } from "@/lib/fullscreen-state";
import { useWindowFullscreen } from "@/lib/use-window-fullscreen";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";

const IS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** `bare` leaves out the round frames, like the buttons of the main top bar. The middle button
 *  fills the whole screen, or with `maximize` only what the taskbar leaves. It leaves the whole screen either way. */
export function WindowControls({ bare = false, maximize = false }: { bare?: boolean; maximize?: boolean }) {
  const { settings } = useSettings();
  const fullscreen = useWindowFullscreen();
  const maximized = useMaximized();
  const large = fullscreen || (maximize && maximized);
  const t = useT();
  if (!IS_TAURI || settings.useNativeTitleBar) return null;
  return (
    <div data-tauri-drag-region="false" className="flex items-center gap-2">
      <Ctl bare={bare} label={t("chrome.minimize")} onClick={minimize}>
        <path d="M3 6.5h7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </Ctl>
      <Ctl bare={bare} label={large ? t("chrome.restore") : t("chrome.maximize")} onClick={() => void (maximize && !fullscreen ? toggleMaximize() : toggleWindowFullscreen())}>
        {large ? (
          <>
            <rect x="2.5" y="4.5" width="6" height="6" stroke="currentColor" strokeWidth="1.4" rx="1" />
            <path d="M5 4.5V3a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5H9" stroke="currentColor" strokeWidth="1.4" fill="none" />
          </>
        ) : (
          <rect x="3" y="3" width="7" height="7" stroke="currentColor" strokeWidth="1.4" rx="1.2" />
        )}
      </Ctl>
      <Ctl bare={bare} label={t("common.close")} onClick={close} danger>
        <path d="M3.5 3.5l6 6M9.5 3.5l-6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </Ctl>
    </div>
  );
}

function Ctl({
  label,
  onClick,
  danger,
  bare,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  bare: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      data-tauri-drag-region="false"
      className={`flex items-center justify-center rounded-full transition-colors ${
        bare ? "h-10 w-10 text-ink" : "h-9 w-9 bg-elevated/85 text-ink-muted ring-1 ring-edge-soft/60 hover:text-ink"
      } ${danger ? "hover:bg-danger hover:text-white" : "hover:bg-raised"}`}
    >
      <svg width="16" height="16" viewBox="0 0 13 13" fill="none">
        {children}
      </svg>
    </button>
  );
}
