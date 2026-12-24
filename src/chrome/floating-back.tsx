import { ArrowLeft } from "lucide-react";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";

/** Goes back from a page that was opened from another one; null on the other pages. */
function useBack(alsoSettings = false): (() => void) | null {
  const { canGoBack, goBack, topKind, chromeHidden } = useView();
  if (!canGoBack || chromeHidden) return null;
  const deep =
    topKind === "meta" ||
    topKind === "collection" ||
    topKind === "person" ||
    topKind === "filter" ||
    topKind === "award" ||
    topKind === "anime-award" ||
    topKind === "service" ||
    topKind === "addon-detail" ||
    topKind === "queue" ||
    (alsoSettings && topKind === "settings");
  return deep ? goBack : null;
}

/** The back button of the themes whose menu is a bar at the top: it stands in the bar. */
export function BarBack() {
  const back = useBack(true);
  const t = useT();
  if (!back) return null;
  return (
    <button
      type="button"
      onClick={back}
      aria-label={t("common.back")}
      title={t("common.back")}
      className="harbor-bar-back -ms-1.5 me-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink/10 text-ink transition-colors hover:bg-ink/20"
    >
      <ArrowLeft size={18} className="dir-icon" />
    </button>
  );
}

export function FloatingBack({
  offsetLeft = "var(--spacing-gutter)",
  offsetTop = 90,
}: {
  offsetLeft?: number | string;
  offsetTop?: number;
}) {
  const back = useBack();
  const t = useT();
  if (!back) return null;
  return (
    <button
      type="button"
      onClick={back}
      aria-label={t("common.back")}
      style={{ position: "fixed", top: offsetTop, insetInlineStart: offsetLeft, zIndex: 70 }}
      className="harbor-floating-back flex h-10 items-center gap-2 rounded-full border border-edge-soft bg-canvas/90 ps-3 pe-5 text-label font-medium text-ink-muted shadow-[0_10px_24px_-12px_rgba(0,0,0,0.6)] transition-colors hover:bg-canvas hover:text-ink"
    >
      <ArrowLeft size={15} className="dir-icon" />
      {t("common.back")}
    </button>
  );
}
