import { useT } from "@/lib/i18n";

/** The one "live" mark of the TV pages. The red is deepened so that the white
 *  on it stays readable in every theme. */
export function LiveBadge({ text, large = false }: { text?: string; large?: boolean }) {
  const t = useT();
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[color-mix(in_oklab,var(--color-danger)_80%,black)] font-bold text-white ${
        large ? "h-8 gap-2 px-3.5 text-field" : "h-6 gap-1.5 px-2.5 text-caption"
      }`}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
      <bdi>{text ?? t("Live")}</bdi>
    </span>
  );
}
