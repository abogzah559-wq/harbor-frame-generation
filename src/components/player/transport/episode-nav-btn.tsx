import { ChevronsLeft, ChevronsRight } from "lucide-react";

export function EpisodeNavBtn({
  direction,
  label,
  onClick,
  disabled,
  iconOnly,
}: {
  direction: "prev" | "next";
  label: string;
  onClick: () => void;
  disabled?: boolean;
  iconOnly?: boolean;
}) {
  const Icon = direction === "prev" ? ChevronsLeft : ChevronsRight;
  return (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex h-11 shrink-0 items-center justify-center rounded-full transition-[background-color,color] ${
        iconOnly ? "w-[min(2.75rem,var(--bar-button,3rem))]" : "mx-1 gap-1.5 px-3.5"
      } ${
        disabled
          ? "cursor-not-allowed text-white/25"
          : "text-white/90 hover:bg-white/10 hover:text-white"
      }`}
    >
      {direction === "prev" && <Icon size={iconOnly ? 22 : 20} strokeWidth={2.2} />}
      {!iconOnly && <span className="whitespace-nowrap text-label font-medium">{label}</span>}
      {direction === "next" && <Icon size={iconOnly ? 22 : 20} strokeWidth={2.2} />}
    </button>
  );
}
