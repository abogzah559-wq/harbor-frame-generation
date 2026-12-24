import { ArrowLeft } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useActiveKid } from "@/lib/profiles";
import { useView } from "@/lib/view";
import { exitWindowFullscreen } from "@/lib/fullscreen-state";

/** The back button at the start of the bar over a page. */
export function BackChip({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <button
      onClick={onClick}
      className="flex h-11 shrink-0 items-center gap-2 rounded-full border border-ink/15 bg-canvas/85 ps-4 pe-5 text-label font-medium text-ink-muted transition-colors hover:border-ink/25 hover:bg-canvas hover:text-ink"
    >
      <ArrowLeft size={16} className="dir-icon" />
      {t("common.back")}
    </button>
  );
}

export function BackChrome() {
  const { canGoBack, goBack, exitPickerToDetail, picker, chromeHidden } = useView();
  const kid = useActiveKid();
  const t = useT();
  if (!canGoBack || chromeHidden) return null;
  // The list of sources goes back to its title, also when the title was not open before it.
  const back = picker
    ? () => {
        void exitWindowFullscreen();
        exitPickerToDetail(picker.meta);
      }
    : goBack;
  if (kid) {
    return (
      <button
        onClick={back}
        className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-white/90 ps-4 pe-6 text-subtitle font-extrabold text-[#0e3a43] shadow-[0_10px_24px_-10px_rgba(20,60,70,0.5)] transition-transform duration-200 hover:scale-[1.05] active:scale-[0.97]"
      >
        <ArrowLeft size={22} strokeWidth={2.8} className="dir-icon" />
        {t("common.back")}
      </button>
    );
  }
  return <BackChip onClick={back} />;
}
