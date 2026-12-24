import { Loader2 } from "lucide-react";
import { t } from "@/lib/i18n";

const Bone = ({ className }: { className: string }) => <div className={`harbor-loading rounded ${className}`} />;

/** What the page will hold, in its place and size, while the addons are asked:
 *  the list with its two rows of filters, or the one best source. */
export function PickerWaiting({ asList }: { asList: boolean }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <p
        className={`flex min-h-[62px] items-center gap-3 text-field font-medium text-ink-muted ${
          asList ? "rounded-lg border border-edge-soft bg-elevated px-4" : "justify-center"
        }`}
      >
        <Loader2 size={19} aria-hidden className="animate-spin text-ink-subtle" />
        {t("Searching streams")}
      </p>
      {asList && (
        <div aria-hidden className="flex gap-2">
          <Bone className="h-10 w-24 rounded-full" />
          <Bone className="h-10 w-24 rounded-full" />
          <Bone className="h-10 w-24 rounded-full" />
        </div>
      )}
      {(asList ? [1, 0.7, 0.45, 0.2] : [1]).map((opacity) => (
        <div
          key={opacity}
          aria-hidden
          style={{ opacity }}
          className="flex h-[195px] items-center gap-5 rounded-lg border border-edge-soft bg-elevated px-5"
        >
          {asList && <Bone className="h-12 w-12 shrink-0 rounded-lg" />}
          <div className="flex flex-1 flex-col gap-3.5">
            <Bone className="h-5 w-44" />
            <Bone className="h-4 w-3/5" />
            <Bone className="h-3.5 w-1/3" />
            <Bone className="h-3.5 w-2/5" />
            <div className="flex gap-2">
              <Bone className="h-6 w-12" />
              <Bone className="h-6 w-12" />
            </div>
          </div>
          <Bone className="h-11 w-11 shrink-0 rounded-full" />
        </div>
      ))}
    </div>
  );
}
