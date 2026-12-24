import { Picture } from "@/components/picture";
import { t } from "@/lib/i18n";
export function Still({
  src,
  alt,
  onClick,
}: {
  src: string | undefined;
  alt: string;
  onClick?: () => void;
}) {
  if (!src) return <div className="aspect-[16/9] rounded-md lg:rounded-lg bg-elevated/45" />;
  if (!onClick) {
    return (
      <div className="relative aspect-[16/9] overflow-hidden rounded-md lg:rounded-lg border border-edge-soft">
        <Picture owner={src} sources={[src]} />
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("Enlarge the picture of {name}", { name: alt })}
      className="group/still relative aspect-[16/9] overflow-hidden rounded-md lg:rounded-lg border border-edge-soft transition-colors duration-200 hover:border-ink"
    >
      <Picture owner={src} sources={[src]} className="transition-transform duration-300 group-hover/still:scale-[1.04]" />
      <div
        aria-hidden
        className="absolute inset-0 bg-canvas/0 transition-colors duration-200 group-hover/still:bg-canvas/20"
      />
    </button>
  );
}
