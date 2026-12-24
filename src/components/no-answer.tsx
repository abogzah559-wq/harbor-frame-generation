import type { ReactNode } from "react";
import { RotateCcw, WifiOff } from "lucide-react";
import { useT } from "@/lib/i18n";

/** What a page shows in the place of what did not come. `useAskAgain` holds its
 *  button. `title` and `text` where more is known than that; `children` beside
 *  the button. */
export function NoAnswer({ onRetry, title, text, className = "", children }: {
  onRetry: () => void;
  title?: string;
  text?: string;
  className?: string;
  children?: ReactNode;
}) {
  const t = useT();
  return (
    <div role="status" className={`empty-state ${className}`}>
      <WifiOff aria-hidden />
      <h2>{title ?? t("Couldn't connect")}</h2>
      <p>{text ?? t("Check your internet connection. Harbor tries again by itself as soon as it is back.")}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onRetry} className="btn btn-primary">
          <RotateCcw size={18} aria-hidden />
          {t("Retry")}
        </button>
        {children}
      </div>
    </div>
  );
}
