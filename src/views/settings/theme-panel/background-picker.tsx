import { t } from "@/lib/i18n";
import { AlertCircle, ImageDown, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Slider } from "../slider";
import { processBackgroundImage } from "./image-utils";
import { errorText } from "@/lib/i18n/errors";

export function BackgroundPicker({
  imageData,
  dim,
  onImageChange,
  onDimChange,
}: {
  imageData: string | null;
  dim: number;
  onImageChange: (data: string | null) => void;
  onDimChange: (dim: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorTimerRef = useRef<number | null>(null);
  const justSetRef = useRef(false);

  const flashError = (text: string) => {
    setError(text);
    if (errorTimerRef.current != null) window.clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => setError(null), 6000);
  };

  useEffect(
    () => () => {
      if (errorTimerRef.current != null) window.clearTimeout(errorTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (justSetRef.current && !imageData) {
      flashError(
        "Couldn't save that background. Your local storage is full. Try a smaller crop or clear cached data.",
      );
      justSetRef.current = false;
    } else if (imageData) {
      justSetRef.current = false;
    }
  }, [imageData]);

  const onFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const processed = await processBackgroundImage(file);
      if (!processed) {
        flashError("Couldn't compress this image small enough. Try a different photo or crop it down.");
        return;
      }
      justSetRef.current = true;
      onImageChange(processed);
    } catch {
      flashError("Couldn't read that image. Try a different file.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-edge-soft bg-elevated/30">
        {imageData ? (
          <>
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{ backgroundImage: `url(${imageData})` }}
            />
            <div className="absolute inset-0" style={{ background: "black", opacity: 0.45 }} />
            <div
              className="absolute inset-0 bg-canvas"
              style={{ opacity: dim }}
            />
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ink-subtle">
            <ImageDown size={32} strokeWidth={1.6} />
            <p className="text-body">{t("No background image")}</p>
          </div>
        )}
        <div className="relative z-10 flex h-full flex-col items-start justify-end gap-1 p-5">
          <p className="text-label font-bold text-ink-muted">
            {t("Live preview")}
          </p>
          <p className="font-display text-display font-medium text-ink">{t("Tonight's picks")}</p>
          <p className="text-body text-ink-muted">{t("Both serif and body text should stay legible at this dim.")}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.currentTarget.files?.[0] ?? null;
            e.currentTarget.value = "";
            void onFile(f);
          }}
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="flex items-center gap-2 rounded-full bg-ink px-5 py-2 text-label font-semibold text-canvas transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 min-h-10"
        >
          <ImageDown size={14} strokeWidth={2.2} />
          {busy ? t("Compressing…") : imageData ? t("Replace image") : t("Choose image")}
        </button>
        {imageData && !busy && (
          <button
            onClick={() => onImageChange(null)}
            className="flex items-center gap-2 rounded-full border border-edge-soft px-5 py-2 text-body font-semibold text-ink-muted transition-colors hover:border-edge hover:text-ink min-h-10"
          >
            <Trash2 size={13} strokeWidth={2.2} />
            {t("Remove")}
          </button>
        )}
        <p className="ms-auto text-body text-ink-muted">
          {t("JPEG / PNG / WebP. Big files auto-compress to fit.")}
        </p>
      </div>
      {error && (
        <div className="flex animate-fade-in items-start gap-2.5 rounded-xl border border-rose-300/30 bg-rose-400/[0.08] px-4 py-3 text-body text-rose-100">
          <AlertCircle size={15} strokeWidth={2.2} className="mt-0.5 shrink-0 text-rose-300" />
          <span>{errorText(error)}</span>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <label className="text-label font-medium text-ink">{t("Dim overlay")}</label>
          <span className="text-body tabular-nums text-ink-muted">{Math.round(dim * 100)}%</span>
        </div>
        <Slider
          min={0}
          max={100}
          value={Math.round(dim * 100)}
          onChange={(v) => onDimChange(v / 100)}
        />
        <p className="text-body text-ink-muted">
          {t("0% shows the raw image. 100% covers it with the theme color. 60-80% is the readable sweet spot.")}
        </p>
      </div>
    </div>
  );
}
