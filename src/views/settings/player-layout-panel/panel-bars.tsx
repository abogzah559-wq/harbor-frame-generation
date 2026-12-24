import { Pencil, RotateCcw, Save, Undo2 } from "lucide-react";
import type { ThemeId } from "@/lib/player-chrome";
import { useT, t as uiText } from "@/lib/i18n";

export function EditLayoutCard({
  theme,
  visibleCount,
  hiddenCount,
  activeProfileName,
  onOpen,
}: {
  theme: ThemeId;
  visibleCount: number;
  hiddenCount: number;
  activeProfileName: string | null;
  onOpen: () => void;
}) {
  const t = useT();
  const themeName = theme === "stremio" ? t("Stremio") : t("Default");
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-label font-medium text-ink">{t("Player layout")}</h3>
        <p className="text-body text-ink-muted">
          {t("Click any control in the live preview to move, hide, or reorder it.")}
        </p>
        <p className="text-body text-ink-muted">
          {activeProfileName ? (
            <>
              {t("Profile")} <span className="text-ink-muted">{uiText(activeProfileName)}</span> · {visibleCount} {t("visible")}
            </>
          ) : (
            <>
              {visibleCount} {t("visible")}
            </>
          )}
          {hiddenCount > 0 ? t(", {hiddenCount} hidden", { hiddenCount: String(hiddenCount) }) : ""} {t("on the {themeName} theme.", { themeName: themeName })}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        className="btn btn-sm btn-primary self-start sm:self-auto"
      >
        <Pencil size={15} strokeWidth={2.2} />
        {t("Edit player layout")}
      </button>
    </div>
  );
}

export function ThemeTabs({ value, onChange }: { value: ThemeId; onChange: (v: ThemeId) => void }) {
  const t = useT();
  const tabs: Array<{ id: ThemeId; label: string; sub: string }> = [
    { id: "default", label: t("Default"), sub: t("Harbor's native player chrome.") },
    { id: "stremio", label: t("Stremio"), sub: t("Familiar Stremio button order.") },
  ];
  return (
    <div className="flex items-center gap-2 rounded-xl bg-surface p-1.5">
      {tabs.map((t) => {
        const selected = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            className={`flex flex-1 flex-col items-start gap-0.5 rounded-xl px-4 py-2.5 text-start transition-colors ${
              selected
                ? "bg-elevated text-ink shadow-[inset_0_0_0_1px_var(--color-edge)]"
                : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
            }`}
          >
            <span className="text-label font-semibold">{t.label}</span>
            <span className="text-body text-ink-muted">{t.sub}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FooterBar({
  dirty,
  justSaved,
  confirmingReset,
  onSave,
  onDiscard,
  onResetAll,
}: {
  dirty: boolean;
  justSaved: boolean;
  confirmingReset: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onResetAll: () => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface px-5 py-4">
      <button
        type="button"
        onClick={onResetAll}
        className={`btn btn-sm ${confirmingReset ? "bg-danger text-white hover:bg-danger!" : "btn-quiet"}`}
      >
        <RotateCcw size={15} strokeWidth={2.4} />
        {confirmingReset ? t("Confirm full reset") : t("Reset all to default")}
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onDiscard}
          disabled={!dirty}
          className="btn btn-sm btn-quiet"
        >
          <Undo2 size={15} strokeWidth={2.4} />
          {t("Discard changes")}
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty}
          className={`btn btn-sm ${justSaved ? "bg-accent/15 text-accent" : "btn-primary"}`}
        >
          <Save size={15} strokeWidth={2.4} />
          {justSaved ? t("Saved") : t("Save changes")}
        </button>
      </div>
    </div>
  );
}
