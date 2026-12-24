import { Search, X } from "lucide-react";
import { useT } from "@/lib/i18n";

/** The search field of a page: finds things on this page only. */
export function SearchField({
  value,
  onChange,
  placeholder,
  className = "",
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
  autoFocus?: boolean;
}) {
  const t = useT();
  return (
    <div className={`relative min-w-0 ${className}`}>
      <Search size={18} strokeWidth={2} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-ink-subtle" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoFocus={autoFocus}
        className="field w-full rounded-full! ps-11! pe-11!"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("Clear search")}
          className="absolute end-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
        >
          <X size={16} strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
