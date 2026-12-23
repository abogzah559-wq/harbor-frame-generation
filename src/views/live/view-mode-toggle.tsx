import { Grid2x2, Home, LayoutGrid, ListTree } from "lucide-react";
import { useT } from "@/lib/i18n";
import { isWindowsDesktop } from "@/lib/platform";

export type ViewMode = "home" | "grid" | "guide" | "multiview";

const MODES = [
  { id: "home", label: "Home", Icon: Home },
  { id: "grid", label: "Grid", Icon: LayoutGrid },
  { id: "guide", label: "Guide", Icon: ListTree },
  { id: "multiview", label: "Multiview", Icon: Grid2x2 },
] as const;

export function ViewModeToggle({ mode, onChange }: { mode: ViewMode; onChange: (m: ViewMode) => void }) {
  const t = useT();
  return (
    <div className="flex h-11 shrink-0 items-center gap-0.5 rounded-full border border-edge-soft bg-elevated p-1">
      {MODES.filter((m) => m.id !== "multiview" || isWindowsDesktop()).map(({ id, label, Icon }) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          aria-pressed={mode === id}
          className={`flex h-full items-center gap-2 rounded-full px-4 text-label font-semibold transition-colors ${
            mode === id ? "bg-ink text-canvas" : "text-ink-muted hover:bg-raised hover:text-ink"
          }`}
        >
          <Icon size={16} strokeWidth={2} />
          {t(label)}
        </button>
      ))}
    </div>
  );
}
