import { Loader2, Settings2, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import {
  boostAttach,
  boostClearError,
  boostClearNotice,
  boostSetHost,
  boostSupported,
  boostToggle,
  useBoost,
  stepLabel,
} from "@/lib/boost";
import { Tooltip } from "../transport/tooltip";
import { svpActive } from "@/views/settings/conflicts";
import { BoostSettingsModal } from "./boost-settings-modal";
import { errorText } from "@/lib/i18n/errors";

/**
 * Player-bar control: click toggles frame generation + upscaling inside
 * Harbor's mpv; the gear (or right-click) opens the settings panel.
 * `live` is false inside the layout-editor preview (no side effects there).
 */
export function BoostControl({
  variant,
  live,
  onMenuOpenChange,
}: {
  variant: "default" | "stremio";
  live: boolean;
  onMenuOpenChange?: (open: boolean) => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { on, busy, calibrating, error, notice, progress } = useBoost();
  const svp = svpActive(settings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const errTimer = useRef<number | null>(null);

  useEffect(() => {
    boostSetHost({
      hwdec: settings.mpvHwdec,
      motionInterp: settings.playerMotionInterp && !svp,
      rtxHdr: settings.playerRtxHdr && !svp,
    });
  }, [settings.mpvHwdec, settings.playerMotionInterp, settings.playerRtxHdr, svp]);

  useEffect(() => {
    onMenuOpenChange?.(settingsOpen);
  }, [settingsOpen, onMenuOpenChange]);

  useEffect(() => {
    if (!live) return;
    return boostAttach();
  }, [live]);

  useEffect(() => {
    if (!error) return;
    if (errTimer.current) window.clearTimeout(errTimer.current);
    errTimer.current = window.setTimeout(() => boostClearError(), 8000);
    return () => {
      if (errTimer.current) window.clearTimeout(errTimer.current);
    };
  }, [error]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => boostClearNotice(), 9000);
    return () => window.clearTimeout(id);
  }, [notice]);

  if (live && !boostSupported()) return null;

  const big = variant === "stremio";
  const iconSize = big ? 26 : 22;
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : null;
  const label = calibrating
    ? t("Measuring your GPU…")
    : busy
    ? progress
      ? `${stepLabel(progress.step)}${pct != null ? ` ${pct}%` : ""}`
      : t("Working…")
    : on
      ? t("Frame Generation: On")
      : t("Frame Generation: Off");

  const main = (
    <button
      type="button"
      onClick={() => {
        if (live) void boostToggle();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setSettingsOpen(true);
      }}
      disabled={busy}
      aria-label={t("Toggle frame generation")}
      aria-pressed={on}
      className={`pointer-events-auto relative flex items-center justify-center transition-[background-color,color] ${
        big ? "h-16 w-14 rounded-s-xl" : "h-12 w-11 rounded-s-full ps-1"
      } ${
        on
          ? big
            ? "bg-white/[0.08] text-accent"
            : "bg-white/22 text-accent hover:bg-white/30"
          : big
            ? "text-white/90 hover:bg-white/[0.05]"
            : "text-white/85 hover:bg-white/10 hover:text-white"
      }`}
    >
      {busy || calibrating ? <Loader2 size={iconSize - 2} className="animate-spin" /> : <Sparkles size={iconSize - 2} />}
      {busy && pct != null && (
        <span className="absolute bottom-1 text-[9px] font-bold tabular-nums text-white/90">{pct}%</span>
      )}
      {on && !busy && (
        <span className="absolute bottom-2 end-1.5 h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_6px_var(--color-accent)]" />
      )}
    </button>
  );

  const gear = (
    <button
      type="button"
      onClick={() => setSettingsOpen(true)}
      aria-label={t("Frame generation settings")}
      className={`pointer-events-auto flex items-center justify-center text-white/60 transition-colors hover:text-white ${
        big ? "h-16 w-7 rounded-e-xl hover:bg-white/[0.05]" : "h-12 w-6 rounded-e-full pe-1 hover:bg-white/10"
      } ${on ? (big ? "bg-white/[0.08]" : "bg-white/22") : ""}`}
    >
      <Settings2 size={big ? 16 : 14} />
    </button>
  );

  return (
    <div className="relative flex items-center">
      <Tooltip label={label}>{main}</Tooltip>
      <Tooltip label={t("Frame generation settings")}>{gear}</Tooltip>
      {error && (
        <div
          role="alert"
          onClick={() => boostClearError()}
          className="pointer-events-auto absolute bottom-[calc(100%+10px)] end-0 w-[320px] cursor-pointer rounded-xl border border-red-400/30 bg-black/85 px-3 py-2 text-[12.5px] leading-snug text-red-200 shadow-xl backdrop-blur-md"
        >
          {errorText(error)}
        </div>
      )}
      {notice && !error && (
        <div
          role="status"
          onClick={() => boostClearNotice()}
          className="pointer-events-auto absolute bottom-[calc(100%+10px)] end-0 w-[320px] cursor-pointer rounded-xl border border-white/15 bg-black/85 px-3 py-2 text-[12.5px] leading-snug text-white/90 shadow-xl backdrop-blur-md"
        >
          {notice}
        </div>
      )}
      {live && calibrating && <Measuring />}
      {settingsOpen && <BoostSettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

/** The video is paused for the measurement: say why, and that it goes on by itself. */
function Measuring() {
  const t = useT();
  const host = (document.fullscreenElement as HTMLElement | null) ?? document.body;
  return createPortal(
    <div
      role="status"
      className="pointer-events-none fixed inset-0 z-[2147482900] flex items-center justify-center bg-black/45 p-6"
    >
      <div className="flex max-w-[440px] items-center gap-5 rounded-[24px] border border-edge bg-elevated px-7 py-6 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
        <Loader2 size={34} className="shrink-0 animate-spin text-accent" />
        <div className="flex flex-col gap-1">
          <span className="text-[18px] font-semibold">{t("Measuring your GPU…")}</span>
          <span className="text-[14.5px] leading-relaxed text-ink-muted">
            {t("Once only, about 10 seconds. The video goes on by itself.")}
          </span>
        </div>
      </div>
    </div>,
    host,
  );
}
