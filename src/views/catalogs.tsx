import { useEffect, useMemo, useState } from "react";
import { Check, EyeOff, Pin, Puzzle, SearchX, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SearchField } from "@/components/search-field";
import { useAuth } from "@/lib/auth";
import { listBrowseCatalogs, type BrowseCatalog } from "@/lib/catalog-browse";
import { useView } from "@/lib/view";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { CatalogShelf } from "./catalogs/catalog-shelf";
import { CatalogManageList } from "./catalogs/catalog-manage-list";
import { AddonFilterSelect } from "./catalogs/addon-filter-select";
import { useCatalogList } from "./catalogs/use-catalog-list";
import { contentType } from "@/lib/i18n/content-type";

export function Catalogs({ active = true }: { active?: boolean }) {
  const t = useT();
  const { authKey } = useAuth();
  const { setView } = useView();
  const { settings, update } = useSettings();
  const [catalogs, setCatalogs] = useState<BrowseCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [addonFilter, setAddonFilter] = useState("all");
  const [customize, setCustomize] = useState(false);
  void active;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void listBrowseCatalogs(authKey).then((list) => {
      if (cancelled) return;
      setCatalogs(list);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [authKey]);

  const pinned = settings.catalogsPinned ?? [];
  const hidden = settings.catalogsHidden ?? [];
  const { types, addons, filtered, pinnedCats, pinnedSet, hiddenSet, groups } = useCatalogList(
    catalogs,
    { query, typeFilter, addonFilter },
    pinned,
    hidden,
  );

  const togglePin = (key: string) =>
    update({
      catalogsPinned: pinned.includes(key) ? pinned.filter((k) => k !== key) : [...pinned, key],
    });
  const toggleHide = (key: string) =>
    update({
      catalogsHidden: hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key],
    });
  const movePin = (key: string, dir: -1 | 1) => {
    const arr = [...pinned];
    const i = arr.indexOf(key);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    update({ catalogsPinned: arr });
  };

  const hiddenCount = useMemo(
    () => (customize ? 0 : catalogs.filter((c) => hiddenSet.has(c.key)).length),
    [customize, catalogs, hiddenSet],
  );

  return (
    <main className="flex-1 overflow-y-auto px-gutter pb-24 pt-24 lg:pt-28">
      <div data-tauri-drag-region className="flex flex-col gap-8">
        <header className="flex flex-col gap-5">
          <PageHeader
            title={t("Catalogs")}
            text={
              customize
                ? t("Choose what shows, what stays hidden, and what sits up top.")
                : t("Everything your addons offer, shown as posters. Scroll, search, or filter to what you want.")
            }
            end={
              !loading &&
              catalogs.length > 0 && (
                <button type="button" onClick={() => setCustomize((v) => !v)} className={`btn btn-sm ${customize ? "btn-primary" : ""}`}>
                  {customize ? <Check size={18} /> : <SlidersHorizontal size={18} />}
                  {customize ? t("Done") : t("Customize")}
                </button>
              )
            }
          />

          {!loading && catalogs.length > 0 && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <SearchField value={query} onChange={setQuery} placeholder={t("Search catalogs")} className="w-full max-w-[360px]" />
                <div className="flex flex-wrap items-center gap-2">
                  <Chip label={t("All")} active={typeFilter === "all"} onClick={() => setTypeFilter("all")} />
                  {types.map((ty) => (
                    <Chip
                      key={ty}
                      label={contentType(ty)}
                      active={typeFilter === ty}
                      onClick={() => setTypeFilter(ty)}
                    />
                  ))}
                </div>
                {addons.length > 1 && (
                  <AddonFilterSelect addons={addons} value={addonFilter} onChange={setAddonFilter} />
                )}
              </div>
            </div>
          )}
        </header>

        {loading ? (
          <ShelfSkeletons />
        ) : catalogs.length === 0 ? (
          <EmptyState onOpenAddons={() => setView("addons")} />
        ) : customize ? (
          filtered.length === 0 ? (
            <NoMatch />
          ) : (
            <CatalogManageList
              filtered={filtered}
              pinnedCats={pinnedCats}
              pinnedSet={pinnedSet}
              hiddenSet={hiddenSet}
              onTogglePin={togglePin}
              onToggleHide={toggleHide}
              onMovePin={movePin}
            />
          )
        ) : pinnedCats.length === 0 && groups.length === 0 ? (
          hiddenCount > 0 ? (
            <AllHidden count={hiddenCount} onCustomize={() => setCustomize(true)} />
          ) : (
            <NoMatch />
          )
        ) : (
          <>
            {pinnedCats.length > 0 && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center gap-2.5">
                  <Pin size={16} className="text-accent" />
                  <h2 className="text-field font-semibold tracking-tight text-ink">{t("Pinned")}</h2>
                  <span className="text-body text-ink-subtle">{pinnedCats.length}</span>
                </div>
                <div className="flex flex-col gap-7">
                  {pinnedCats.map((c) => (
                    <CatalogShelf key={c.key} catalog={c} />
                  ))}
                </div>
              </section>
            )}
            {groups.map((g) => (
              <section key={g.name} className="flex flex-col gap-4">
                <div className="flex items-center gap-2.5">
                  {g.logo ? (
                    <img src={g.logo} alt="" draggable={false} className="h-6 w-6 rounded-[6px] object-contain" />
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-elevated text-caption font-bold text-ink-subtle ring-1 ring-edge-soft">
                      {g.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <h2 className="text-field font-semibold tracking-tight text-ink">{g.name}</h2>
                  <span className="text-body text-ink-subtle">{g.cats.length}</span>
                </div>
                <div className="flex flex-col gap-7">
                  {g.cats.map((c) => (
                    <CatalogShelf key={c.key} catalog={c} />
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </div>
    </main>
  );
}

function Chip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`chip ${active ? "chip-on" : ""}`}
    >
      {label}
    </button>
  );
}

function ShelfSkeletons() {
  return (
    <div className="flex flex-col gap-10">
      {[0, 1, 2].map((s) => (
        <div key={s} className="flex flex-col gap-3">
          <div className="harbor-loading h-4 w-32 rounded-full" />
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="harbor-loading aspect-[2/3] w-36 shrink-0 rounded-[var(--poster-radius,12px)]" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function NoMatch() {
  const t = useT();
  return (
    <div className="empty-state">
      <SearchX size={44} strokeWidth={1.5} aria-hidden />
      <h2>{t("No catalogs match your search.")}</h2>
      <p>{t("Try a different filter.")}</p>
    </div>
  );
}

function AllHidden({ count, onCustomize }: { count: number; onCustomize: () => void }) {
  const t = useT();
  return (
    <div className="empty-state">
      <EyeOff size={44} strokeWidth={1.5} aria-hidden />
      <h2>
        {count === 1
          ? t("You've hidden the one catalog that matched.")
          : t("You've hidden every catalog that matched.")}
      </h2>
      <button onClick={onCustomize} className="btn">
        <SlidersHorizontal size={18} />
        {t("Customize")}
      </button>
    </div>
  );
}

function EmptyState({ onOpenAddons }: { onOpenAddons: () => void }) {
  const t = useT();
  return (
    <div className="empty-state">
      <Puzzle size={44} strokeWidth={1.5} aria-hidden />
      <h2>{t("No catalogs yet")}</h2>
      <p>{t("Install a Stremio addon and its catalogs show up here as poster rails, ready to browse.")}</p>
      <button onClick={onOpenAddons} className="btn btn-primary">
        {t("Browse addons")}
      </button>
    </div>
  );
}
