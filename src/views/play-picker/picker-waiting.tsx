import { Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";

/** The places of the first sources while the addons are asked. */
export function PickerWaiting() {
  return (
    <div role="status" className="flex flex-col gap-3">
      <p className="flex items-center justify-center gap-3 py-2 text-label font-medium text-ink-muted">
        <Loader2 size={17} aria-hidden className="animate-spin text-ink-subtle" />
        {t("Searching streams")}
      </p>
      {[1, 0.7, 0.45, 0.2].map((opacity) => (
        <div key={opacity} aria-hidden style={{ opacity }} className="flex items-center gap-5 rounded-lg border border-edge-soft bg-elevated px-5 py-4">
          <div className="harbor-loading h-12 w-12 shrink-0 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2.5">
            <div className="harbor-loading h-4 w-40 rounded" />
            <div className="harbor-loading h-3.5 w-3/5 rounded" />
            <div className="harbor-loading h-3 w-2/5 rounded" />
          </div>
          <div className="harbor-loading h-11 w-11 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}
