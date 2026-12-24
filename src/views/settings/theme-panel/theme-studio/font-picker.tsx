import { t } from "@/lib/i18n";
import { Check } from "lucide-react";
import { FONT_PAIRS, type FontPairId } from "@/lib/theme";
import { CustomFontTiles } from "../custom-font-tiles";

export function FontPicker({
  pairValue,
  customValue,
  onPickPair,
  onPickCustom,
}: {
  pairValue: FontPairId;
  customValue: string | null;
  onPickPair: (id: FontPairId) => void;
  onPickCustom: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-2.5">
      {Object.values(FONT_PAIRS).map((p) => {
        const active = pairValue === p.id && !customValue;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onPickPair(p.id)}
            className={`relative flex flex-col gap-1.5 rounded-lg border p-3.5 text-start transition-colors ${
              active
                ? "border-accent/80 bg-accent-soft"
                : "border-transparent bg-surface hover:bg-elevated"
            }`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span
                className="truncate text-display"
                data-own-font
                style={{ fontFamily: p.display, fontWeight: 600 }}
              >
                {t("Harbor")} Aa
              </span>
              {active && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent text-canvas">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </div>
            <span className="truncate text-body text-ink-muted" data-own-font style={{ fontFamily: p.sans }}>
              {t("Pick up an episode")}
            </span>
            <span className="mt-1 text-label font-semibold text-ink-muted">
              {t(p.name)}
            </span>
          </button>
        );
      })}

      <CustomFontTiles
        compact
        activeId={customValue}
        onSelect={onPickCustom}
        onClear={() => onPickPair(pairValue)}
      />
    </div>
  );
}
