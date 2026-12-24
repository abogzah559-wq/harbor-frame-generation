import { useT } from "@/lib/i18n";

/** Where you are in the setup: lines like the ones under the banners. */
export function Dots({ count, active, onJump }: { count: number; active: number; onJump: (i: number) => void }) {
  const t = useT();
  return (
    <div className="flex">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          onClick={() => onJump(i)}
          aria-label={t("Step {n}", { n: i + 1 })}
          aria-current={i === active ? "step" : undefined}
          className="group/line flex h-10 items-center pe-2.5"
        >
          <span
            className={`h-1 rounded-full transition-[width,background-color] duration-300 ${
              i === active ? "w-12 bg-ink" : i < active ? "w-7 bg-ink/60" : "w-7 bg-ink/20 group-hover/line:bg-ink/40"
            }`}
          />
        </button>
      ))}
    </div>
  );
}
