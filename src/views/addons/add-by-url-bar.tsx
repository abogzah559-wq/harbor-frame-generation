import { Link } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";

export function AddByUrlBar({
  onSubmit,
  compact = false,
}: {
  onSubmit: (raw: string) => Promise<void>;
  compact?: boolean;
}) {
  const t = useT();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const v = value.trim();
    if (!v || busy) return;
    setBusy(true);
    try {
      await onSubmit(v);
      setValue("");
    } finally {
      setBusy(false);
    }
  };
  const heightClass = compact ? "h-11" : "h-14";
  const radius = compact ? "rounded-pill" : "rounded-xl";
  const placeholder = compact
    ? t("Paste manifest URL or stremio:// link")
    : t("Install from URL: paste any manifest or stremio:// link");
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        className={`field flex! ${heightClass} min-w-0 flex-1 items-center gap-3 ${radius}!`}
      >
        <Link size={18} strokeWidth={2} className="shrink-0 text-ink-subtle" />
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text").trim();
            if (text) {
              e.preventDefault();
              setValue(text);
            }
          }}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className={`h-full min-w-0 flex-1 bg-transparent text-field text-ink placeholder:text-ink-subtle outline-none`}
        />
      </div>
      {value.trim().length > 0 && (
        <button
          onClick={() => void submit()}
          disabled={!value.trim() || busy}
          className={`btn btn-primary ${compact ? "" : "h-14 rounded-xl"}`}
        >
          {busy ? t("Installing…") : t("Install")}
        </button>
      )}
    </div>
  );
}
