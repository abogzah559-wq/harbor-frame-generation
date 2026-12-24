import { formatDate, t } from "@/lib/i18n";
import { formatTimeLabel, RULER_HEIGHT_PX, SLOT_MIN, SLOT_PX } from "./guide-utils";

export function GuideTimeRuler({
  windowStart,
  windowMinutes,
  todayMs,
  nowAt,
  edge,
}: {
  windowStart: number;
  windowMinutes: number;
  todayMs: number;
  /** pixels from the start of the hours to the present moment; null: not in them */
  nowAt: number | null;
  /** width of the channel column, which covers what is scrolled under it */
  edge: number;
}) {
  const slots: { ms: number; major: boolean }[] = [];
  for (let m = 0; m < windowMinutes; m += SLOT_MIN) {
    const ms = windowStart + m * 60_000;
    slots.push({ ms, major: new Date(ms).getMinutes() === 0 });
  }
  return (
    <div className="relative flex border-b border-edge-soft bg-surface" style={{ height: RULER_HEIGHT_PX }}>
      {slots.map((slot, i) => (
        <div key={slot.ms} className="relative shrink-0" style={{ width: SLOT_PX }}>
          <div className="flex h-8 items-end gap-2 whitespace-nowrap px-3 text-body">
            <span className={slot.major ? "font-semibold text-ink" : "font-medium text-ink-subtle"}>
              {formatTimeLabel(slot.ms)}
            </span>
            {(i === 0 || (slot.major && !sameDay(slot.ms, todayMs))) && (
              <span className="text-caption text-ink-subtle">{dayHint(slot.ms, todayMs)}</span>
            )}
          </div>
          <div className={`absolute bottom-0 start-0 w-px bg-edge ${slot.major ? "h-5" : "h-2"}`} />
        </div>
      ))}
      {nowAt != null && (
        // the mark has the lower half of the ruler to itself, and stays at the
        // edge when the present is scrolled away
        <div aria-hidden className="pointer-events-none absolute bottom-0 end-0" style={{ insetInlineStart: nowAt - 22 }}>
          <span
            className="sticky flex h-[22px] w-[46px] items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--color-danger)_80%,black)] text-micro font-bold text-white"
            style={{ insetInlineStart: edge + 4 }}
          >
            {t("Now")}
          </span>
        </div>
      )}
    </div>
  );
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

export function dayHint(ms: number, todayMs: number): string {
  if (sameDay(ms, todayMs)) return t("Today");
  const d = new Date(ms);
  const today = new Date(todayMs);
  const diffDays = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86_400_000,
  );
  if (diffDays === 1) return t("Tomorrow");
  if (diffDays === -1) return t("Yesterday");
  return formatDate(d, { weekday: "short" });
}
