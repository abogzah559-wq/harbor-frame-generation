import { FitText } from "@/components/fit-text";
import { useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { NewBadge, UpcomingBadge } from "../badges";
import { SeasonMenu } from "./season-menu";

export type PickerItem = {
  key: string;
  /** empty for an entry that is only known by the name of its `meta` */
  name: string;
  count: number;
  year?: string;
  from?: string;
  to?: string;
  isNew?: boolean;
  isUpcoming?: boolean;
  extra?: boolean;
  /** another series of the same story */
  related?: boolean;
  /** what an extra is: a film, an OVA */
  kind?: string;
  /** the entry of an anime site: its own name stands under that of the season */
  meta?: Meta;
};

function SeasonRow({ item, active, onClick }: { item: PickerItem; active: boolean; onClick: () => void }) {
  const t = useT();
  const own = useArabicMeta(item.meta)?.name;
  const about = [
    item.kind,
    item.count > 0 &&
      !(item.kind && item.count === 1) &&
      (item.count === 1 ? t("{n} episode", { n: item.count }) : t("{n} episodes", { n: item.count })),
    item.year ?? (item.isUpcoming && t("Date not set")),
  ].filter(Boolean);
  return (
    <button
      aria-current={active || undefined}
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start transition-colors ${
        active ? "bg-ink/10 text-ink" : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
      }`}
    >
      <div className="flex min-w-0 flex-col">
        <span className="flex items-center gap-2 text-label font-medium">
          <FitText data-season-name lines={2}>{item.name || own}</FitText>
          {item.isNew && <NewBadge />}
          {item.isUpcoming && <UpcomingBadge />}
        </span>
        {item.name && own && (
          <FitText lines={2} className="text-body text-ink-muted">
            {own}
          </FitText>
        )}
        <span className="text-caption text-ink-subtle">{about.join(" · ")}</span>
      </div>
    </button>
  );
}

export function SeasonArcPicker({
  items,
  activeKey,
  onSelect,
  mode,
  onModeChange,
}: {
  items: PickerItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  mode?: "seasons" | "arcs";
  onModeChange?: (m: "seasons" | "arcs") => void;
}) {
  const t = useT();
  const current = items.find((i) => i.key === activeKey) ?? items[0];
  const currentName = useArabicMeta(current?.meta)?.name;
  // The badge of the season on show already says it.
  const hasUnseenNew = !current?.isNew && items.some((i) => i.isNew && i.key !== activeKey);

  const groups = [
    { items: items.filter((i) => !i.extra && !i.related) },
    { title: t("Movies & Specials"), items: items.filter((i) => i.extra) },
    { title: t("Related series"), items: items.filter((i) => i.related) },
  ].filter((g) => g.items.length > 0);

  return (
    <SeasonMenu
      label={current?.name || currentName || t("Seasons")}
      badge={current?.isNew ? <NewBadge /> : current?.isUpcoming ? <UpcomingBadge /> : undefined}
      dot={hasUnseenNew}
      className="py-1.5"
    >
      {({ close, maxHeight }) => (
        <>
          {mode && onModeChange && (
            <div className="flex items-center gap-1 border-b border-edge-soft/60 px-2 pb-2 pt-1">
              {(["seasons", "arcs"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => onModeChange(m)}
                  className={`h-8 flex-1 rounded-full px-3 text-label font-medium transition-colors ${
                    mode === m ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {m === "seasons" ? t("Seasons") : t("Arcs")}
                </button>
              ))}
            </div>
          )}
          <div className="overflow-y-auto" style={{ maxHeight }}>
            {groups.map((group, i) => (
              <div key={group.title ?? ""}>
                {group.title && (
                  <div
                    className={`px-4 pb-1.5 pt-2.5 text-caption font-semibold text-ink-subtle ${
                      i > 0 ? "mt-1 border-t border-edge-soft/60" : ""
                    }`}
                  >
                    {group.title}
                  </div>
                )}
                {group.items.map((item) => (
                  <SeasonRow
                    key={item.key}
                    item={item}
                    active={item.key === activeKey}
                    onClick={() => {
                      onSelect(item.key);
                      close();
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </SeasonMenu>
  );
}
