import { FitText } from "@/components/fit-text";
import type { TvdbSeasonTypeOption } from "@/lib/providers/tvdb";
import { useT, formatDate } from "@/lib/i18n";
import type { PickerItem } from "./season-arc-picker";
import { SeasonMenu } from "./season-menu";

function fmtMonth(d?: string): string {
  if (!d) return "";
  const date = new Date(d.length <= 10 ? `${d}T00:00:00` : d);
  if (Number.isNaN(date.getTime())) return "";
  return formatDate(date, { month: "short", year: "numeric" });
}

function isOngoing(to?: string): boolean {
  if (!to) return false;
  const d = new Date(to.length <= 10 ? `${to}T00:00:00` : to);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() > now.getFullYear() ||
    (d.getFullYear() === now.getFullYear() && d.getMonth() >= now.getMonth())
  );
}

function dateSub(item: PickerItem, ongoing: boolean, current: string): string {
  if (item.from && item.to) {
    const from = fmtMonth(item.from);
    const to = fmtMonth(item.to);
    if (from && to) {
      if (ongoing) return `${from} - ${current}`;
      return from === to ? from : `${from} - ${to}`;
    }
  }
  return item.year ?? "";
}

export function TvdbOrderPanel({
  items,
  activeKey,
  onSelect,
  orderTypes,
  activeType,
  onSelectType,
}: {
  items: PickerItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  orderTypes: TvdbSeasonTypeOption[];
  activeType: string;
  onSelectType: (v: TvdbSeasonTypeOption["value"]) => void;
}) {
  const t = useT();
  const current = items.find((i) => i.key === activeKey) ?? items[0];

  return (
    <SeasonMenu label={current?.name ?? t("Seasons")} width={340} room={300}>
      {({ close, maxHeight }) => (
        <>
          {orderTypes.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 border-b border-edge-soft/60 p-2">
              {orderTypes.map((o) => {
                const on =
                  o.value === activeType || (activeType === "official" && o.value === "aired");
                return (
                  <button
                    key={o.value}
                    onClick={() => onSelectType(o.value)}
                    className={`h-8 rounded-full px-3 text-body font-medium transition-colors ${
                      on ? "bg-ink text-canvas" : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
                    }`}
                  >
                    {t(o.label)}
                  </button>
                );
              })}
            </div>
          )}
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-4 pb-1 pt-2.5 text-caption font-semibold text-ink-subtle">
            <span>{t("Season")}</span>
            <span>{t("Episodes")}</span>
          </div>
          <div className="overflow-y-auto pb-1.5" style={{ maxHeight }}>
            {items.map((item) => {
              const ongoing = isOngoing(item.to);
              return (
                <OrderRow
                  key={item.key}
                  name={item.name}
                  sub={dateSub(item, ongoing, t("Current"))}
                  count={item.count}
                  active={item.key === activeKey}
                  ongoing={ongoing}
                  ongoingLabel={t("Ongoing")}
                  onClick={() => {
                    onSelect(item.key);
                    close();
                  }}
                />
              );
            })}
          </div>
        </>
      )}
    </SeasonMenu>
  );
}

function OrderRow({
  name,
  sub,
  count,
  active,
  ongoing,
  ongoingLabel,
  onClick,
}: {
  name: string;
  sub: string;
  count: number;
  active: boolean;
  ongoing?: boolean;
  ongoingLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-current={active || undefined}
      onClick={onClick}
      className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2.5 text-start transition-colors ${
        active ? "bg-ink/10 text-ink" : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
      }`}
    >
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <FitText lines={2} className="text-label font-medium">{name}</FitText>
          {ongoing && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-1.5 py-0.5 text-micro font-semibold text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {ongoingLabel}
            </span>
          )}
        </span>
        {sub && <span className="text-caption text-ink-subtle">{sub}</span>}
      </span>
      <span className="tabular-nums text-body text-ink-subtle">{count}</span>
    </button>
  );
}
