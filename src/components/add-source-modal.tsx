import { useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { parseSourceRows, type SourceRow } from "@/lib/custom-sources";
import { errorText } from "@/lib/i18n/errors";
import { useEscape } from "@/lib/use-escape";

export function AddSourceModal({
  isOpen,
  onClose,
  onSave,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (rows: SourceRow[]) => void;
}) {
  const t = useT();
  const [mode, setMode] = useState<"url" | "json">("url");
  const [url, setUrl] = useState("");
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEscape(isOpen, onClose);

  const handleSave = async () => {
    setError("");
    setLoading(true);
    let rows: SourceRow[] = [];

    try {
      if (mode === "url") {
        if (!url.trim()) throw new Error(t("URL cannot be empty"));
        const res = await fetch(url.trim());
        if (!res.ok) throw new Error(t("Failed to fetch JSON"));
        const text = await res.text();
        rows = parseSourceRows(text);
      } else {
        if (!jsonText.trim()) throw new Error(t("JSON cannot be empty"));
        rows = parseSourceRows(jsonText);
      }

      if (rows.length === 0) {
        throw new Error(t("Invalid SourceRow JSON format"));
      }
      onSave(rows);
      onClose();
    } catch (err: any) {
      setError(err.message || t("An error occurred"));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="pointer-events-auto fixed inset-0 z-[120] flex items-center justify-center bg-black/72 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex w-full max-w-[420px] flex-col gap-6 rounded-2xl border border-edge-soft bg-elevated/95 px-8 py-8 shadow-[0_30px_80px_-25px_rgba(0,0,0,0.85)] animate-in zoom-in-95 fade-in duration-200">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-heading font-medium tracking-tight text-ink">{t("Add Custom Source")}</h2>
            <p className="text-body leading-relaxed text-ink-muted">{t("Provide a JSON link or paste it directly.")}</p>
          </div>
          <button
            onClick={onClose}
            className="btn btn-sm btn-icon"
            aria-label={t("Cancel")}
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex gap-1 rounded-full bg-ink/6 p-1">
          {([["url", "JSON URL"], ["json", "Paste JSON"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`chip chip-quiet flex-1 ${mode === id ? "chip-on" : ""}`}
            >
              {t(label)}
            </button>
          ))}
        </div>

        {mode === "url" ? (
          <input
            value={url}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUrl(e.target.value)}
            placeholder="https://example.com/sources.json"
            aria-label={t("JSON URL")}
            dir="ltr"
            autoFocus
            className="field w-full"
          />
        ) : (
          <textarea
            value={jsonText}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setJsonText(e.target.value)}
            placeholder='[ { "id": "...", "title": "Directors", "folders": [ ... ] } ]'
            aria-label={t("Paste JSON")}
            dir="ltr"
            className="field field-area h-48 w-full resize-none font-mono"
          />
        )}

        {error && <p className="text-body font-medium text-red-400">{errorText(error)}</p>}

        <div className="mt-2 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={loading}
            className="btn"
          >
            {t("Cancel")}
          </button>
          <button
            onClick={handleSave}
            disabled={loading || !(mode === "url" ? url : jsonText).trim()}
            className="btn btn-primary"
          >
            {loading ? t("Loading...") : t("Add Source")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
