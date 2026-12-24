import { X } from "lucide-react";
import { useOnboarding } from "@/lib/onboarding";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useT } from "@/lib/i18n";

/** Told once, until Play is pressed or the line is closed. */
export function usePlayModeHint() {
  const { settings } = useSettings();
  const { isDismissed, dismiss } = useOnboarding();
  return { visible: settings.instantPlay && !isDismissed("play-mode-hint"), close: () => dismiss("play-mode-hint") };
}

/** One quiet line in the free strip under the row of buttons, and after them for the keyboard. */
export function PlayModeHint({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { openSettings } = useView();
  return (
    <div className="animate-nudge-in absolute start-0 top-full z-30 mt-4 flex h-8 w-max max-w-[calc(100vw-6rem)] items-center gap-2 text-body text-ink-muted">
      <p className="min-w-0 truncate">
        <span className="font-medium text-ink">{t("Auto-loading the best stream")}.</span>{" "}
        {t("Switch to Manual in settings if you'd rather pick the source yourself.")}
      </p>
      <button
        type="button"
        onClick={() => openSettings("player")}
        className="shrink-0 whitespace-nowrap font-medium text-ink underline underline-offset-4 transition-colors hover:text-accent"
      >
        {t("Open settings")}
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("Dismiss")}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-raised hover:text-ink"
      >
        <X size={14} />
      </button>
    </div>
  );
}
