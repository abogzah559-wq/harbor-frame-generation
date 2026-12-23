import { Pencil, RotateCcw, Plus } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { HomeRowCustomization } from "@/lib/home-customization";

export function CustomizeBar({
  editMode,
  customization,
  onToggleEdit,
  onReset,
  onAddSource,
}: {
  editMode: boolean;
  customization: HomeRowCustomization;
  onToggleEdit: () => void;
  onReset: () => void;
  onAddSource?: () => void;
}) {
  const t = useT();
  const hasChanges =
    customization.order.length > 0 ||
    customization.hidden.length > 0 ||
    Object.keys(customization.renamed).length > 0;
  return (
    <div className="flex items-center justify-end gap-2">
      {editMode && hasChanges && (
        <button
          onClick={onReset}
          className="btn btn-sm"
        >
          <RotateCcw size={16} strokeWidth={2} />
          {t("Reset")}
        </button>
      )}
      {editMode && onAddSource && (
        <button
          onClick={onAddSource}
          className="btn btn-sm"
        >
          <Plus size={16} strokeWidth={2} />
          {t("Add Source")}
        </button>
      )}
      <button
        onClick={onToggleEdit}
        className={`btn btn-sm ${editMode ? "btn-primary" : "btn-quiet -me-4"}`}
      >
        <Pencil size={16} strokeWidth={2} />
        {editMode ? t("Done editing") : t("Customize home")}
      </button>
    </div>
  );
}
