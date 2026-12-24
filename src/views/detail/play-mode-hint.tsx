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
        // One quiet line in the free strip under the button.
        <div
          ref={popoverRef}
          className="animate-nudge-in absolute start-0 top-full z-30 mt-4 flex h-8 w-max max-w-[calc(100vw-6rem)] items-center gap-2 text-body text-ink-muted"
        >
          <p className="min-w-0 truncate">
            <span className="font-medium text-ink">{t("Auto-loading the best stream")}.</span>{" "}
            {t("Switch to Manual in settings if you'd rather pick the source yourself.")}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openSettings("player");
            }}
            className="shrink-0 whitespace-nowrap font-medium text-ink underline underline-offset-4 transition-colors hover:text-accent"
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
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-raised hover:text-ink"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </span>
  );
}
