import { t } from "@/lib/i18n";
import type { Severity } from "@/lib/bug-report";

const OPTIONS: Array<{ id: Severity; label: string; sub: string }> = [
  { id: "low", label: "Low", sub: "cosmetic, minor" },
  { id: "normal", label: "Normal", sub: "annoying" },
  { id: "high", label: "High", sub: "feature broken" },
  { id: "critical", label: "Critical", sub: "app unusable" },
];

const TONE: Record<Severity, string> = {
  low: "border-ink bg-elevated text-ink",
  normal: "border-ink bg-elevated text-ink",
  high: "border-accent bg-accent/10 text-accent",
  critical: "border-danger bg-danger/10 text-danger",
};

export function SeverityPicker({
  value,
  onChange,
}: {
  value: Severity;
  onChange: (v: Severity) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {OPTIONS.map((o) => {
        const selected = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-start transition-colors ${
              selected
                ? TONE[o.id]
                : "border-transparent bg-surface text-ink-muted hover:bg-elevated hover:text-ink"
            }`}
          >
            <span className="text-label font-semibold">{t(o.label)}</span>
            <span className="text-body text-ink-muted">{t(o.sub)}</span>
          </button>
        );
      })}
    </div>
  );
}
