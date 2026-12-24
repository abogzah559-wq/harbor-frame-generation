import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { AiModel, PROVIDER_NAME } from "@/lib/ai-models";
import { ProviderLogo } from "@/components/ai-provider-logo";
import { FitText } from "@/components/fit-text";

export function AiModelSelect({
  value,
  onChange,
  models,
  defaultModel,
}: {
  value: string;
  onChange: (v: string) => void;
  models: AiModel[];
  defaultModel: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);
  const current = models.find((m) => m.id === value) ?? models.find((m) => m.id === defaultModel);
  return (
    <div className="flex items-center gap-2.5 px-1">
      <span className="shrink-0 text-body text-ink-muted">{t("Model")}</span>
      <div ref={ref} className="relative flex-1">
        <button
          onClick={() => setOpen((v) => !v)}
          className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-start transition-colors min-h-10 ${
            open ? "border-edge bg-elevated" : "border-transparent bg-surface hover:bg-elevated"
          }`}
        >
          {current ? (
            <>
              <ProviderLogo provider={current.provider} />
              <span className="flex min-w-0 flex-1 items-baseline gap-2">
                <FitText className="text-label font-medium text-ink">{current.label}</FitText>
                <span className="shrink-0 text-body text-ink-muted">{PROVIDER_NAME[current.provider]}</span>
              </span>
            </>
          ) : (
            <span className="flex-1 truncate font-mono text-body text-ink-muted">
              {value || t("Choose a model")}
            </span>
          )}
          <ChevronDown
            size={14}
            className={`shrink-0 text-ink-muted transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
        {open && (
          <div className="absolute inset-x-0 top-[calc(100%+6px)] z-30 flex max-h-[320px] flex-col overflow-y-auto rounded-lg border border-edge bg-canvas py-1.5 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.7)]">
            {models.map((m) => {
              const sel = m.id === value;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    onChange(m.id);
                    setOpen(false);
                  }}
                  className={`flex items-center gap-2.5 px-3.5 py-2 text-start transition-colors min-h-10 ${
                    sel ? "bg-elevated" : "hover:bg-elevated/60"
                  }`}
                >
                  <ProviderLogo provider={m.provider} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <FitText className={`text-label text-ink ${sel ? "font-semibold" : ""}`}>
                      {m.label}
                    </FitText>
                    <span className="flex flex-wrap items-center gap-1">
                      {m.recommended && (
                        <span className="shrink-0 rounded-[5px] bg-accent/15 px-1.5 py-px text-caption font-bold text-accent">
                          {t("Recommended")}
                        </span>
                      )}
                      {m.free && (
                        <span className="shrink-0 rounded-[5px] bg-accent/15 px-1.5 py-px text-caption font-bold text-accent">
                          {m.provider === "groq" ? t("Free tier") : t("Free")}
                        </span>
                      )}
                      <span className="text-label text-ink-muted">
                        {PROVIDER_NAME[m.provider]}
                      </span>
                    </span>
                  </span>
                  {sel && <Check size={14} className="shrink-0 text-accent" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
