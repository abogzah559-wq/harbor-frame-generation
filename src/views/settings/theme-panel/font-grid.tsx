import { t } from "@/lib/i18n";
import { Check } from "lucide-react";
import { FONT_PAIRS, type FontPairId } from "@/lib/theme";
import { CustomFontTiles } from "./custom-font-tiles";

export function FontGrid({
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
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {[FONT_PAIRS.thmanyah, ...Object.values(FONT_PAIRS).filter((p) => p.id !== "thmanyah")].map((p) => {
        const active = p.id === pairValue && !customValue;
        return (
          <button
            key={p.id}
            onClick={() => onPickPair(p.id)}
            className={`flex flex-col gap-3 rounded-xl border p-5 text-start transition-colors ${
              active ? "border-ink bg-elevated/40" : "border-transparent bg-surface hover:bg-elevated"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-label font-semibold text-ink">{t(p.name)}</span>
              {active && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink text-canvas">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1">
              <span
                className="text-display font-medium text-ink"
                data-own-font
                style={{ fontFamily: p.display }}
              >
                {t("Harbor")} Aa
              </span>
              <span className="text-body text-ink-muted" data-own-font style={{ fontFamily: p.sans }}>
                {t("The quick brown fox jumps over the lazy dog")}
              </span>
            </div>
            <p className="text-body text-ink-muted">{t(p.blurb)}</p>
          </button>
        );
      })}

      <CustomFontTiles
        activeId={customValue}
        onSelect={onPickCustom}
        onClear={() => onPickPair(pairValue)}
      />
    </div>
  );
}
