import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { FitText } from "@/components/fit-text";
import { WindowControls } from "@/chrome/window-controls";
import { useT } from "@/lib/i18n";

/** The bar of a page that covers the whole window: the way back first, and last
 *  the window's own buttons, where the main top bar has them. */
export function PageBar({
  title,
  text,
  onBack,
  backLabel,
  busy = false,
  children,
}: {
  title: ReactNode;
  text?: ReactNode;
  onBack: () => void;
  /** where it leads, if that is not clear */
  backLabel?: string;
  busy?: boolean;
  children?: ReactNode;
}) {
  const t = useT();
  const label = backLabel ?? t("Back");
  return (
    <header
      data-tauri-drag-region
      className="relative z-50 flex h-20 shrink-0 items-center gap-4 border-b border-edge-soft bg-canvas px-gutter"
    >
      <button type="button" onClick={onBack} disabled={busy} aria-label={label} title={label} className="btn btn-icon">
        <ArrowLeft size={19} strokeWidth={2.2} className="dir-icon" />
      </button>
      <div data-tauri-drag-region className="flex min-w-0 flex-1 flex-col">
        <FitText as="h1" data-tauri-drag-region className="section-title">
          {title}
        </FitText>
        {text && (
          <FitText as="p" data-tauri-drag-region className="text-caption text-ink-muted">
            {text}
          </FitText>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">{children}</div>
      <WindowControls bare />
    </header>
  );
}

/** The window's own buttons alone, at the same place. */
export function WindowCorner() {
  return (
    <div className="absolute end-gutter top-5 z-30">
      <WindowControls bare />
    </div>
  );
}
