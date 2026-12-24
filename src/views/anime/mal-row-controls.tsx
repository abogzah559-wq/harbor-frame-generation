import { Check } from "lucide-react";
import { MalLogo } from "@/components/icons/mal-logo";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";

const ROWS = [
  { key: "yourMalLists", label: "Your MAL lists" },
] as const;

export function MalRowControls() {
  const t = useT();
  const { settings, update } = useSettings();
  const hidden = settings.animeMalRowsHidden;
  const toggle = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    update({ animeMalRowsHidden: next });
  };
  return (
    <div className="flex items-center gap-2">
      <span className="me-1 flex items-center gap-1.5 text-label font-medium text-ink-muted">
        <MalLogo className="h-[12px] w-auto text-ink" />
        {t("MAL rows")}
      </span>
      {ROWS.map((r) => {
        const on = !hidden.includes(r.key);
        return (
          <button
            key={r.key}
            type="button"
            onClick={() => toggle(r.key)}
            aria-pressed={on}
            className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-label font-medium transition-colors ${
              on
                ? "border-transparent bg-raised text-ink"
                : "border-edge text-ink-muted hover:text-ink"
            }`}
          >
            {on && <Check size={14} className="text-accent" />}
            {t(r.label)}
          </button>
        );
      })}
    </div>
  );
}
