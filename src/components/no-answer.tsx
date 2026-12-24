import { RotateCcw, WifiOff } from "lucide-react";
import { useT } from "@/lib/i18n";

/** What a page shows in the place of lists that did not come. `useAskAgain` holds its button. */
export function NoAnswer({ onRetry, className = "" }: { onRetry: () => void; className?: string }) {
  const t = useT();
  return (
    <div role="status" className={`empty-state ${className}`}>
      <WifiOff aria-hidden />
      <h2>{t("Couldn't connect")}</h2>
      <p>{t("Check your internet connection. Harbor tries again by itself as soon as it is back.")}</p>
      <button type="button" onClick={onRetry} className="btn btn-primary">
        <RotateCcw size={18} aria-hidden />
        {t("Retry")}
      </button>
    </div>
  );
}
