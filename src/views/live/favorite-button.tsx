import { Star } from "lucide-react";
import { useT } from "@/lib/i18n";

export function FavoriteButton({
  active,
  onToggle,
  size = 16,
  variant = "overlay",
}: {
  active: boolean;
  onToggle: () => void;
  size?: number;
  variant?: "overlay" | "inline";
}) {
  const t = useT();
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onToggle();
      }}
      aria-label={active ? t("Remove from favorites") : t("Add to favorites")}
      aria-pressed={active}
      className={
        variant === "overlay"
          ? `flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              active
                ? "bg-canvas/85 text-accent hover:bg-canvas"
                : "bg-canvas/85 text-ink opacity-0 hover:bg-canvas focus-visible:opacity-100 group-hover:opacity-100"
            }`
          : `flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
              active
                ? "text-accent hover:bg-elevated"
                : "text-ink-subtle hover:bg-elevated hover:text-ink"
            }`
      }
    >
      <Star
        size={size}
        strokeWidth={active ? 0 : 1.9}
        fill={active ? "currentColor" : "none"}
      />
    </button>
  );
}
