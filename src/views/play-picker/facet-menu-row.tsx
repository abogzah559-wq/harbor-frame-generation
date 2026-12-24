import { Check, ChevronDown, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { FormatBadge, type BadgeKind } from "@/components/format-badge";
import { summarizeFilter, type CustomStreamFilter } from "@/lib/streams/custom-filters";
import { facetBadge } from "./filter-builder/badge-maps";
import type { FacetDim, FacetOption } from "./stream-facets";
import { t } from "@/lib/i18n";

export type FacetRowEntry = {
  dim: FacetDim;
  options: FacetOption[];
  total: number;
  value: string;
};

export function FacetMenuRow({
  facets,
  onFacet,
  filters,
  activeFilterId,
  onSelectFilter,
  onNewFilter,
  onEditFilter,
}: {
  facets: FacetRowEntry[];
  onFacet: (key: string, value: string) => void;
  filters: CustomStreamFilter[];
  activeFilterId: string | null;
  onSelectFilter: (id: string | null) => void;
  onNewFilter: () => void;
  onEditFilter: (filter: CustomStreamFilter) => void;
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const visible = facets.filter((f) => f.options.length >= 2 || f.value !== "all");
  const narrowed = facets.some((f) => f.value !== "all") || activeFilterId !== null;
  const reset = () => {
    for (const f of facets) if (f.value !== "all") onFacet(f.dim.key, "all");
    if (activeFilterId !== null) onSelectFilter(null);
    setOpenKey(null);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {visible.map((f) => (
        <FacetMenu
          key={f.dim.key}
          entry={f}
          open={openKey === f.dim.key}
          onToggle={() => setOpenKey((k) => (k === f.dim.key ? null : f.dim.key))}
          onClose={() => setOpenKey(null)}
          onPick={(v) => {
            onFacet(f.dim.key, v);
            setOpenKey(null);
          }}
        />
      ))}
      {(visible.length > 0 || filters.length > 0) && <span className="mx-1 h-4 w-px shrink-0 bg-edge-soft" />}
      {filters.map((f) => (
        <SavedChip
          key={f.id}
          filter={f}
          active={activeFilterId === f.id}
          onToggle={() => onSelectFilter(activeFilterId === f.id ? null : f.id)}
          onEdit={() => onEditFilter(f)}
        />
      ))}
      <button
        type="button"
        onClick={onNewFilter}
        title={filters.length > 0 ? t("New filter") : t("Create a custom filter")}
        className="btn btn-sm"
      >
        <Plus size={13} strokeWidth={2.6} />
        {filters.length === 0 && t("Filter")}
      </button>
      {narrowed && (
        <button
          type="button"
          onClick={reset}
          className="h-10 px-3 text-body font-semibold text-ink-muted transition-colors hover:text-ink"
        >
          {t("Reset")}
        </button>
      )}
    </div>
  );
}

function FacetMenu({
  entry,
  open,
  onToggle,
  onClose,
  onPick,
}: {
  entry: FacetRowEntry;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onPick: (value: string) => void;
}) {
  const active = entry.value !== "all";
  const badgeSlot = entry.options.some((o) => facetBadge(entry.dim.key, o.key) !== null);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`chip ${active ? "chip-on" : ""}`}
      >
        {active ? entry.value : t(entry.dim.label)}
        <ChevronDown
          size={12}
          strokeWidth={2.4}
          className={`transition-transform duration-150 ${open ? "rotate-180" : ""} ${
            active ? "text-canvas/70" : "text-ink-subtle"
          }`}
        />
      </button>
      {open && (
        <>
          <button
            type="button"
            aria-label={t("Close menu")}
            onClick={onClose}
            className="fixed inset-0 z-10 cursor-default"
          />
          <div className="absolute start-0 top-full z-20 mt-2 min-w-[176px] rounded-md bg-elevated p-1 ring-1 ring-edge shadow-[0_18px_44px_-14px_rgba(0,0,0,0.7)]">
            <MenuItem
              label="All"
              count={entry.total}
              selected={!active}
              badge={null}
              badgeSlot={badgeSlot}
              onClick={() => onPick("all")}
            />
            {entry.options.map((o) => (
              <MenuItem
                key={o.key}
                label={o.key}
                count={o.count}
                selected={entry.value === o.key}
                badge={facetBadge(entry.dim.key, o.key)}
                badgeSlot={badgeSlot}
                onClick={() => onPick(o.key)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function MenuItem({
  label,
  count,
  selected,
  badge,
  badgeSlot,
  onClick,
}: {
  label: string;
  count: number;
  selected: boolean;
  badge: BadgeKind | null;
  badgeSlot: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-start text-label transition-colors hover:bg-raised ${
        selected ? "font-semibold text-ink" : "text-ink-muted"
      }`}
    >
      {badgeSlot && (
        <span className="flex w-12 shrink-0 items-center">
          {badge && <FormatBadge kind={badge} size="xs" />}
        </span>
      )}
      <span className="flex-1 truncate">{t(label)}</span>
      <span className="text-caption text-ink-subtle">{count}</span>
      <Check
        size={13}
        strokeWidth={2.6}
        className={selected ? "text-ink" : "invisible"}
      />
    </button>
  );
}

function SavedChip({
  filter,
  active,
  onToggle,
  onEdit,
}: {
  filter: CustomStreamFilter;
  active: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  return (
    <span
      className={`group flex items-center rounded-full text-body font-semibold transition-colors ${
        active
          ? "bg-ink text-canvas"
          : "bg-elevated text-ink-muted ring-1 ring-edge-soft hover:bg-raised hover:text-ink"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={active}
        title={summarizeFilter(filter)}
        className="h-10 max-w-[180px] truncate pe-1 ps-4"
      >
        {filter.name}
      </button>
      <button
        type="button"
        onClick={onEdit}
        aria-label={t("Edit {name}", { name: filter.name })}
        className={`flex h-10 w-8 items-center justify-center rounded-full pe-2 transition-colors ${
          active ? "text-canvas/70 hover:text-canvas" : "text-ink-subtle hover:text-ink"
        }`}
      >
        <Pencil size={14} />
      </button>
    </span>
  );
}
