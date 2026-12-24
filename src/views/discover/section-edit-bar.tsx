import { Eye, EyeOff } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { useT } from "@/lib/i18n";

export function SectionEditBar({
  name,
  hidden,
  onToggle,
}: {
  name: string;
  hidden: boolean;
  onToggle: () => void;
}) {
  const t = useT();
  return (
    <div className="mb-2 flex items-center gap-1.5 rounded-xl border border-edge-soft bg-canvas/60 px-2 py-1.5">
      <button
        onClick={onToggle}
        title={hidden ? t("Show section") : t("Hide section")}
        className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
          hidden ? "bg-danger/15 text-danger hover:bg-danger/25" : "text-ink-muted hover:bg-raised hover:text-ink"
        }`}
      >
        {hidden ? <EyeOff size={14} strokeWidth={2.2} /> : <Eye size={14} strokeWidth={2.2} />}
      </button>
      <FitText className="flex-1 text-label font-medium text-ink">{name}</FitText>
      {hidden && (
        <span className="rounded-md bg-danger/15 px-2 py-0.5 text-caption font-semibold text-danger">
          {t("Hidden")}
        </span>
      )}
    </div>
  );
}
