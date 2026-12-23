import { X } from "lucide-react";
import { useRef } from "react";
import { useOnboarding } from "@/lib/onboarding";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useT } from "@/lib/i18n";

export function PlayModeHint({ children }: { children: React.ReactNode }) {
  const t = useT();
  const { settings } = useSettings();
  const { isDismissed, dismiss } = useOnboarding();
  const { openSettings } = useView();
  const visible = settings.instantPlay && !isDismissed("play-mode-hint");
  const popoverRef = useRef<HTMLDivElement>(null);

  return (
    <span
      className="relative inline-flex"
      onClickCapture={(e) => {
        if (!visible) return;
        if (popoverRef.current && popoverRef.current.contains(e.target as Node)) return;
        dismiss("play-mode-hint");
      }}
    >
      {children}
      {visible && (
        // One line in the free strip under the button: above it are the title and the facts.
        <div
          ref={popoverRef}
          className="animate-nudge-in absolute start-0 top-full z-30 mt-2 flex h-10 w-max max-w-[calc(100vw-6rem)] items-center gap-2.5 rounded-full border border-edge-soft bg-elevated/95 pe-1.5 ps-4 backdrop-blur-md shadow-[0_18px_50px_-20px_rgba(0,0,0,0.65)]"
        >
          <div className="absolute bottom-full start-10 -mb-1.5 h-3 w-3 rotate-45 border-s border-t border-edge-soft bg-elevated rtl:border-e rtl:border-s-0" />
          <p className="shrink-0 whitespace-nowrap text-[13px] font-semibold text-ink">{t("Auto-loading the best stream")}</p>
          <p className="min-w-0 truncate text-[12px] text-ink-subtle">
            {t("Switch to Manual in settings if you'd rather pick the source yourself.")}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openSettings("player");
            }}
            className="shrink-0 whitespace-nowrap text-[12px] font-semibold text-accent transition-colors hover:underline"
          >
            {t("Open settings")}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              dismiss("play-mode-hint");
            }}
            aria-label={t("Dismiss")}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </span>
  );
}
