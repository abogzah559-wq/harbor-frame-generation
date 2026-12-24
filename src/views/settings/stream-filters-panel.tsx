import { Filter, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { summarizeFilter, type CustomStreamFilter } from "@/lib/streams/custom-filters";
import { FilterBuilder } from "../play-picker/filter-builder";
import { Section } from "./shared";

export function StreamFiltersPanel() {
  const t = useT();
  const { settings, update } = useSettings();
  const filters = settings.customStreamFilters ?? [];
  const [editing, setEditing] = useState<CustomStreamFilter | null>(null);
  const [building, setBuilding] = useState(false);

  const persist = (next: CustomStreamFilter[]) => update({ customStreamFilters: next });

  const upsert = (filter: CustomStreamFilter) => {
    const exists = filters.some((f) => f.id === filter.id);
    persist(exists ? filters.map((f) => (f.id === filter.id ? filter : f)) : [...filters, filter]);
    setEditing(null);
    setBuilding(false);
  };

  const rename = (id: string, name: string) =>
    persist(filters.map((f) => (f.id === id ? { ...f, name } : f)));

  const remove = (id: string) => persist(filters.filter((f) => f.id !== id));

  const closeBuilder = () => {
    setEditing(null);
    setBuilding(false);
  };

  return (
    <Section
      untitled
      title={t("Saved stream filters")}
    >
      <div className="flex flex-col gap-3 rounded-xl bg-surface p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-label font-bold text-ink-muted">
            <Filter size={15} strokeWidth={2.2} />
            {t("YOUR FILTERS")}
          </span>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setBuilding(true);
            }}
            className="btn btn-sm btn-primary"
          >
            <Plus size={16} strokeWidth={2.2} />
            {t("New filter")}
          </button>
        </div>
        <p className="text-body text-ink-muted">
          {t("A filter hides every source that doesn't match all of its conditions. The ones you leave blank are ignored.")}
        </p>

        {filters.length === 0 ? (
          <div className="rounded-lg border border-dashed border-edge-soft/60 bg-canvas/20 px-3 py-6 text-center text-body text-ink-muted">
            {t("No saved filters yet. Hit New filter to build one.")}
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {filters.map((f) => (
              <li
                key={f.id}
                className="flex items-center gap-3 rounded-lg bg-surface px-3.5 py-2.5"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <input
                    type="text"
                    value={f.name}
                    onChange={(e) => rename(f.id, e.target.value)}
                    placeholder={t("Untitled filter")}
                    maxLength={60}
                    spellCheck={false}
                    className="field w-full max-w-[380px] font-semibold"
                  />
                  <span className="w-fit max-w-full truncate rounded-full bg-canvas/70 px-2 py-0.5 text-caption font-medium text-ink-muted ring-1 ring-edge-soft/60">
                    {summarizeFilter(f)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBuilding(false);
                    setEditing(f);
                  }}
                  aria-label={t("Edit filter")}
                  className="btn btn-sm btn-quiet"
                >
                  <Pencil size={12} strokeWidth={2} />
                  {t("Edit")}
                </button>
                <button
                  type="button"
                  onClick={() => remove(f.id)}
                  aria-label={t("Delete filter")}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-danger/15 hover:text-danger"
                >
                  <Trash2 size={12} strokeWidth={1.9} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FilterBuilder
        open={building || editing != null}
        initial={editing}
        onSave={upsert}
        onDelete={remove}
        onClose={closeBuilder}
      />
    </Section>
  );
}
