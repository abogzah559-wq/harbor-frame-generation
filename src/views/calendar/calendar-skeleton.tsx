import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { orderedWeekdayNames } from "./utils";

const CHIPS_PER_CELL = [
  2, 0, 1, 3, 0, 1, 0,
  2, 1, 0, 0, 2, 1, 3,
  0, 1, 0, 2, 0, 1, 2,
  0, 1, 0, 3, 1, 0, 2,
  0, 1, 0, 2, 1, 0, 1,
  0, 2, 0, 1, 3, 0, 1,
];

export function CalendarSkeleton() {
  const t = useT();
  const { settings } = useSettings();
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-7 gap-2">
        {orderedWeekdayNames(settings.weekStartsMonday).map((d) => (
          <div
            key={d}
            className="px-2 text-caption font-bold text-ink-subtle"
          >
            {t(d)}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-2">
        {CHIPS_PER_CELL.map((chips, i) => (
          <div
            key={i}
            className="flex min-h-[112px] flex-col gap-1.5 rounded-xl border border-edge-soft bg-elevated/15 p-2"
          >
            <span className="harbor-loading h-3 w-5 rounded-full" />
            <div className="flex flex-col gap-1.5">
              {Array.from({ length: chips }).map((_, j) => (
                <span key={j} className="harbor-loading h-5 w-full rounded-md" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
